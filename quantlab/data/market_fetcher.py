"""Zero-dependency market data fetcher with graceful offline synthetic fallback.

Uses Python's standard-library ``urllib.request`` to fetch daily OHLCV CSVs from
Stooq (e.g. ``https://stooq.com/q/d/l/?s=spy.us&i=d``). If network access is
disabled, times out, or returns malformed data, transparently falls back to
``quantlab.data.synthetic_market.simulate_ohlcv_series``.
"""

from __future__ import annotations

import io
import re
import ssl
import urllib.error
import urllib.parse
import urllib.request

import pandas as pd

from quantlab.data.synthetic_market import simulate_ohlcv_series

STOOQ_DAILY_URL = "https://stooq.com/q/d/l/?s={symbol}&i=d"
REQUIRED_OHLC_COLUMNS = ("Open", "High", "Low", "Close")
TICKER_ALLOWLIST_RE = re.compile(r"\A[A-Za-z0-9._-]{1,20}\Z", re.ASCII)
PRIMARY_STOOQ_HOSTS: frozenset[str] = frozenset({"stooq.com"})
ALLOWED_REDIRECT_HOSTS: frozenset[str] = frozenset({"stooq.com", "www.stooq.com"})
MAX_CSV_BYTES: int = 5 * 1024 * 1024  # 5 MiB upper bound on downloaded CSV payloads
_READ_CHUNK_BYTES: int = 64 * 1024


def validate_ticker(symbol: str) -> str:
    """Validate and normalize a Stooq ticker symbol against a strict allowlist.

    Permits only 1-20 ASCII characters from ``[A-Za-z0-9._-]`` and explicitly
    rejects path traversal sequences (``..``), leading/trailing dots, URL
    delimiters, schemes, whitespace, and control/CRLF characters.
    """
    if not isinstance(symbol, str):
        raise ValueError(f"Ticker symbol must be a string, got {type(symbol).__name__}.")
    if not TICKER_ALLOWLIST_RE.fullmatch(symbol):
        raise ValueError(f"Invalid ticker symbol {symbol!r}: violates allowlist.")
    if ".." in symbol or symbol.startswith(".") or symbol.endswith("."):
        raise ValueError(f"Invalid ticker symbol {symbol!r}: disallowed dot sequence.")
    return symbol.lower()


def validate_stooq_url(url: str, *, allow_www: bool = False) -> str:
    """Ensure ``url`` uses strictly HTTPS on an allowlisted Stooq hostname."""
    if not isinstance(url, str) or not url:
        raise ValueError("URL must be a non-empty string.")
    if any(ord(ch) <= 0x20 or ord(ch) == 0x7F for ch in url):
        raise ValueError(f"Blocked URL containing control or whitespace characters: {url!r}")

    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme.lower() != "https":
        raise ValueError(f"Blocked non-HTTPS URL scheme: {parsed.scheme!r}")
    if parsed.username is not None or parsed.password is not None:
        raise ValueError("Blocked URL containing embedded credentials.")
    if parsed.port not in (None, 443):
        raise ValueError(f"Blocked non-standard HTTPS port: {parsed.port!r}")

    host = (parsed.hostname or "").lower()
    allowed_hosts = ALLOWED_REDIRECT_HOSTS if allow_www else PRIMARY_STOOQ_HOSTS
    if host not in allowed_hosts:
        raise ValueError(f"Blocked disallowed host: {host!r}")
    return url


def build_stooq_url(symbol: str) -> str:
    """Validate ``symbol`` and construct a verified ``https://stooq.com`` URL."""
    clean_symbol = validate_ticker(symbol)
    url = STOOQ_DAILY_URL.format(symbol=urllib.parse.quote(clean_symbol, safe=""))
    return validate_stooq_url(url, allow_www=False)


class SafeStooqRedirectHandler(urllib.request.HTTPRedirectHandler):
    """Redirect handler allowing only HTTPS redirects to ``stooq.com`` or ``www.stooq.com``."""

    max_redirections = 3
    max_repeats = 2

    def redirect_request(
        self,
        req: urllib.request.Request,
        fp: object,
        code: int,
        msg: str,
        headers: object,
        newurl: str,
    ) -> urllib.request.Request | None:
        if not isinstance(newurl, str) or any(ord(ch) <= 0x20 or ord(ch) == 0x7F for ch in newurl):
            raise urllib.error.URLError(f"Blocked unsafe redirect location: {newurl!r}")
        resolved_url = urllib.parse.urljoin(req.full_url, newurl)
        try:
            validate_stooq_url(resolved_url, allow_www=True)
        except ValueError as exc:
            raise urllib.error.URLError(str(exc)) from exc
        return super().redirect_request(req, fp, code, msg, headers, resolved_url)


def build_safe_stooq_opener() -> urllib.request.OpenerDirector:
    """Create a hardened ``urllib`` opener allowing only HTTPS requests to Stooq.

    Uses ``urllib.request.build_opener`` with ``SafeStooqRedirectHandler`` and
    strict default TLS verification, while stripping unsafe scheme handlers
    (``file://``, ``http://``, ``ftp://``, ``data:``).
    """
    base_opener = urllib.request.build_opener(
        urllib.request.HTTPSHandler(context=ssl.create_default_context()),
        SafeStooqRedirectHandler,
    )
    blocked_handlers = (
        urllib.request.FileHandler,
        urllib.request.FTPHandler,
        urllib.request.DataHandler,
        urllib.request.HTTPHandler,
    )
    safe_opener = urllib.request.OpenerDirector()
    for handler in base_opener.handlers:
        if isinstance(handler, blocked_handlers):
            continue
        safe_opener.add_handler(handler)
    return safe_opener


def read_bounded_response(resp: object, max_bytes: int = MAX_CSV_BYTES) -> bytes:
    """Read response stream up to ``max_bytes`` bytes, rejecting oversized payloads."""
    if max_bytes <= 0:
        raise ValueError("max_bytes must be a positive integer.")

    headers = getattr(resp, "headers", None)
    if headers is not None:
        content_length = headers.get("Content-Length") if hasattr(headers, "get") else None
        if content_length is not None:
            try:
                declared_len = int(str(content_length).strip())
            except ValueError:
                declared_len = -1
            if declared_len > max_bytes:
                raise ValueError(
                    f"Declared Content-Length ({declared_len} bytes) exceeds limit ({max_bytes} bytes)."
                )

    chunks: list[bytes] = []
    total = 0
    while total <= max_bytes:
        remaining = (max_bytes + 1) - total
        chunk = resp.read(min(_READ_CHUNK_BYTES, remaining))  # type: ignore[attr-defined]
        if not chunk:
            break
        if not isinstance(chunk, (bytes, bytearray)):
            raise ValueError("Network response stream did not return bytes.")
        chunks.append(bytes(chunk))
        total += len(chunk)
        if total > max_bytes:
            raise ValueError(
                f"Response payload exceeded maximum allowed size of {max_bytes} bytes."
            )
    return b"".join(chunks)


def fetch_stooq_ohlcv(
    symbol: str = "spy.us",
    timeout: float = 5.0,
    fallback_n_steps: int = 504,
    seed: int = 42,
    allow_network: bool = True,
) -> tuple[pd.DataFrame, str]:
    """Fetch daily OHLCV data for ``symbol`` from Stooq with offline fallback.

    Parameters
    ----------
    symbol : str
        Stooq ticker symbol (e.g. ``"spy.us"``, ``"qqq.us"``, ``"aapl.us"``).
    timeout : float
        HTTP socket timeout in seconds.
    fallback_n_steps : int
        Number of business days to synthesize if the download fails.
    seed : int
        Random seed used by the synthetic fallback.
    allow_network : bool
        If ``False``, skip HTTP entirely and return the deterministic synthetic
        fallback immediately (useful for offline runs and deterministic tests).

    Returns
    -------
    df : pd.DataFrame
        OHLCV DataFrame indexed by ascending ``Date``.
    source : str
        Either ``"stooq"`` or ``"synthetic_fallback"``.

    Raises
    ------
    ValueError
        If ``symbol`` fails strict ticker allowlist validation.
    """
    clean_symbol = validate_ticker(symbol)

    if allow_network:
        url = build_stooq_url(clean_symbol)
        req = urllib.request.Request(
            url,
            headers={"User-Agent": "QuantPath/0.1 (Python urllib)"},
        )
        opener = build_safe_stooq_opener()
        try:
            with opener.open(req, timeout=timeout) as resp:
                final_url = getattr(resp, "geturl", lambda: url)()
                if final_url:
                    validate_stooq_url(final_url, allow_www=True)
                raw_bytes = read_bounded_response(resp, max_bytes=MAX_CSV_BYTES)
            raw_text = raw_bytes.decode("utf-8", errors="replace").strip()
            if raw_text and "No data" not in raw_text:
                df = pd.read_csv(io.StringIO(raw_text))
                if "Date" in df.columns and all(c in df.columns for c in REQUIRED_OHLC_COLUMNS):
                    df["Date"] = pd.to_datetime(df["Date"], errors="coerce")
                    df = df.dropna(subset=["Date", "Close"]).sort_values("Date").set_index("Date")
                    if len(df) >= 20:
                        if "Volume" not in df.columns:
                            df["Volume"] = 0
                        return df[["Open", "High", "Low", "Close", "Volume"]].copy(), "stooq"
        except (urllib.error.URLError, TimeoutError, OSError, ValueError):
            pass

    fallback_df = simulate_ohlcv_series(symbol=clean_symbol, n_steps=fallback_n_steps, seed=seed)
    return fallback_df, "synthetic_fallback"


def fetch_panel(
    symbols: list[str],
    timeout: float = 5.0,
    fallback_n_steps: int = 504,
    seed: int = 42,
    allow_network: bool = True,
) -> tuple[pd.DataFrame, dict[str, str]]:
    """Fetch aligned daily Close prices for a list of symbols.

    Missing intermediate dates across symbols are forward-filled (Pandas 3.0
    ``.ffill()``) and leading NaNs dropped.
    """
    closes: dict[str, pd.Series] = {}
    sources: dict[str, str] = {}

    for idx, sym in enumerate(symbols):
        df, src = fetch_stooq_ohlcv(
            symbol=sym,
            timeout=timeout,
            fallback_n_steps=fallback_n_steps,
            seed=seed + idx * 17,
            allow_network=allow_network,
        )
        closes[sym] = df["Close"]
        sources[sym] = src

    panel = pd.DataFrame(closes).sort_index().ffill().dropna()
    return panel, sources
