"""Security & Input Hardening Test Suite for QuantPath.

Covers:
1. Strict ticker allowlist validation & sanitization in ``market_fetcher.py`` and
   ``universe.py`` (preventing URL/header/CRLF/path/scheme injection with zero
   unsafe network calls and clean rejection/fallback).
2. HTTPS + ``stooq.com`` URL allowlist and ``SafeStooqRedirectHandler`` SSRF /
   scheme-downgrade protections (blocking ``file://``, ``http://``, internal IPs,
   protocol-relative redirects, and lookalike domains).
3. Bounded network response reads (``MAX_CSV_BYTES`` streaming cap and
   ``Content-Length`` pre-check preventing memory exhaustion).
4. PDF metadata and extracted-text privacy verification on
   ``quantlab/output/capstone_research_report.pdf``.
5. Static AST & regex security audit across ``quantlab/**/*.py`` confirming zero
   dangerous execution, deserialization, shell injection, or raw ``urlopen``.
"""

from __future__ import annotations

import ast
import base64
import getpass
import io
import re
import unittest
import urllib.error
import urllib.request
import zlib
from pathlib import Path
from unittest import mock

from quantlab.capstone import universe as universe_mod
from quantlab.data import market_fetcher as mf

QUANTLAB_ROOT = Path(__file__).resolve().parents[1]
PDF_REPORT_PATH = QUANTLAB_ROOT / "output" / "capstone_research_report.pdf"


class _TrackingStream:
    """Mock response stream tracking total bytes read to verify bounded reads."""

    def __init__(
        self,
        total_size: int,
        fill_byte: bytes = b"A",
        headers: dict[str, str] | None = None,
        url: str = "https://stooq.com/q/d/l/?s=spy.us&i=d",
    ) -> None:
        self._remaining = total_size
        self._fill = fill_byte
        self.bytes_read = 0
        self.read_calls = 0
        self.headers = headers or {}
        self._url = url

    def geturl(self) -> str:
        return self._url

    def read(self, amt: int = -1) -> bytes:
        self.read_calls += 1
        if self._remaining <= 0:
            return b""
        n = self._remaining if amt < 0 else min(amt, self._remaining)
        self._remaining -= n
        self.bytes_read += n
        return self._fill * n

    def __enter__(self) -> _TrackingStream:
        return self

    def __exit__(self, *args: object) -> None:
        return None


class _MockResponse:
    """Simple context-manager HTTP response backed by BytesIO."""

    def __init__(
        self,
        payload: bytes,
        url: str = "https://stooq.com/q/d/l/?s=spy.us&i=d",
        headers: dict[str, str] | None = None,
    ) -> None:
        self._buf = io.BytesIO(payload)
        self._url = url
        self.headers = headers or {}

    def geturl(self) -> str:
        return self._url

    def read(self, amt: int = -1) -> bytes:
        return self._buf.read(amt)

    def __enter__(self) -> _MockResponse:
        return self

    def __exit__(self, *args: object) -> None:
        return None


class TestTickerValidationAndSanitization(unittest.TestCase):
    """Verify strict ticker allowlist enforcement in market_fetcher and universe."""

    MALICIOUS_TICKERS = (
        "file:///etc/passwd",
        "file://C:/Windows/win.ini",
        "http://127.0.0.1/admin",
        "https://evil.com/payload",
        "../secret",
        "..\\secret",
        "spy..us",
        "..",
        ".hidden",
        "spy.",
        "spy.us&inject=1",
        "spy.us?extra=1",
        "spy.us#fragment",
        "spy\r\nX-Inject: 1",
        "spy.us\n",
        "spy\t.us",
        "spy us",
        "a" * 21,
        "",
        "   ",
        "spy/us",
        "spy\\us",
        "sp\x00y.us",
        "spÿ.us",
    )

    def test_valid_tickers_accepted_and_normalized(self) -> None:
        for raw, expected in (
            ("spy.us", "spy.us"),
            ("SPY.US", "spy.us"),
            ("brk-b.us", "brk-b.us"),
            ("A_1-2.US", "a_1-2.us"),
            ("c", "c"),
            ("a" * 20, "a" * 20),
        ):
            self.assertEqual(mf.validate_ticker(raw), expected)
            url = mf.build_stooq_url(raw)
            self.assertTrue(url.startswith("https://stooq.com/q/d/l/?s="))

    def test_malicious_tickers_rejected_with_zero_network_calls(self) -> None:
        fake_opener = mock.MagicMock()
        with mock.patch.object(mf, "build_safe_stooq_opener", return_value=fake_opener):
            for bad in self.MALICIOUS_TICKERS:
                with self.subTest(ticker=bad):
                    with self.assertRaises(ValueError):
                        mf.validate_ticker(bad)
                    with self.assertRaises(ValueError):
                        mf.build_stooq_url(bad)
                    with self.assertRaises(ValueError):
                        mf.fetch_stooq_ohlcv(bad, allow_network=True)
            # Non-string inputs must also be rejected cleanly
            for non_str in (None, 123, ["spy.us"]):
                with self.assertRaises(ValueError):
                    mf.validate_ticker(non_str)  # type: ignore[arg-type]
                with self.assertRaises(ValueError):
                    mf.fetch_stooq_ohlcv(non_str, allow_network=True)  # type: ignore[arg-type]

        fake_opener.open.assert_not_called()

    def test_universe_stooq_basket_all_valid(self) -> None:
        for sector, symbols in universe_mod.STOOQ_BASKET.items():
            for sym in symbols:
                with self.subTest(sector=sector, sym=sym):
                    clean = mf.validate_ticker(sym)
                    url = mf.build_stooq_url(f"{clean}.us")
                    self.assertTrue(url.startswith("https://stooq.com/"))

    def test_universe_loader_skips_malicious_tickers_and_falls_back_cleanly(self) -> None:
        poisoned_basket = {
            sector: [
                "file:///etc/passwd",
                "../secret",
                "spy.us&inject=1",
                "spy\r\nX-Inject: 1",
                "a" * 25,
                "",
            ]
            for sector in universe_mod.SECTORS
        }
        fake_opener = mock.MagicMock()
        with (
            mock.patch.dict(universe_mod.STOOQ_BASKET, poisoned_basket, clear=True),
            mock.patch.object(universe_mod, "build_safe_stooq_opener", return_value=fake_opener),
        ):
            panel = universe_mod.load_stooq_universe(n_days=200, min_assets=1, fallback_seed=7)

        fake_opener.open.assert_not_called()
        self.assertEqual(panel.source, "calibrated_synthetic_panel")
        self.assertEqual(panel.returns.shape, (200, 80))


class TestURLAndRedirectPolicy(unittest.TestCase):
    """Verify strict HTTPS + Stooq host allowlist on requests and redirects."""

    def test_validate_stooq_url_policy(self) -> None:
        # Allowed primary URL
        ok_url = "https://stooq.com/q/d/l/?s=spy.us&i=d"
        self.assertEqual(mf.validate_stooq_url(ok_url), ok_url)

        # www.stooq.com allowed only when explicitly permitted (redirects)
        www_url = "https://www.stooq.com/q/d/l/?s=spy.us&i=d"
        with self.assertRaises(ValueError):
            mf.validate_stooq_url(www_url, allow_www=False)
        self.assertEqual(mf.validate_stooq_url(www_url, allow_www=True), www_url)

        disallowed_urls = (
            "http://stooq.com/q/d/l/?s=spy.us&i=d",
            "file:///etc/passwd",
            "ftp://stooq.com/q/d/l/?s=spy.us&i=d",
            "data:text/plain,Date,Open,High,Low,Close",
            "https://evil.com/q/d/l/?s=spy.us&i=d",
            "https://stooq.com.evil.com/q/d/l/?s=spy.us&i=d",
            "https://127.0.0.1/q/d/l/?s=spy.us&i=d",
            "https://169.254.169.254/latest/meta-data/",
            "https://[::1]/secret",
            "https://user:pass@stooq.com/q/d/l/?s=spy.us&i=d",
            "https://stooq.com@evil.com/q/d/l/?s=spy.us&i=d",
            "https://stooq.com:8443/q/d/l/?s=spy.us&i=d",
            "https://stooq.com/q/d/l/?s=spy.us\r\nX-Inject: 1",
            "",
        )
        for bad_url in disallowed_urls:
            with self.subTest(url=bad_url):
                with self.assertRaises(ValueError):
                    mf.validate_stooq_url(bad_url, allow_www=True)

    def test_safe_redirect_handler_allowlist(self) -> None:
        handler = mf.SafeStooqRedirectHandler()
        orig_req = urllib.request.Request("https://stooq.com/q/d/l/?s=spy.us&i=d")

        # Allowed redirects: https stooq.com, https www.stooq.com, and relative path
        for target in (
            "https://stooq.com/q/d/l/?s=spy.us&i=d",
            "https://www.stooq.com/q/d/l/?s=spy.us&i=d",
            "/q/d/l/?s=spy.us&i=d",
        ):
            with self.subTest(allowed_redirect=target):
                new_req = handler.redirect_request(orig_req, None, 302, "Found", {}, target)
                self.assertIsNotNone(new_req)
                assert new_req is not None
                self.assertTrue(new_req.full_url.startswith("https://"))

        # Blocked redirects: http downgrade, file://, internal IP, metadata IP, external host, protocol-relative, CRLF
        blocked_targets = (
            "http://stooq.com/q/d/l/?s=spy.us&i=d",
            "file:///etc/passwd",
            "https://127.0.0.1/secret",
            "https://169.254.169.254/latest/meta-data/",
            "https://evil.com/steal",
            "//evil.com/steal",
            "https://stooq.com.evil.com/steal",
            "https://stooq.com/ok\r\nX-Injected: yes",
        )
        for bad_target in blocked_targets:
            with self.subTest(blocked_redirect=bad_target):
                with self.assertRaises(urllib.error.URLError):
                    handler.redirect_request(orig_req, None, 302, "Found", {}, bad_target)

    def test_safe_opener_blocks_non_https_schemes(self) -> None:
        opener = mf.build_safe_stooq_opener()
        self.assertIn("https", opener.handle_open)
        for forbidden_scheme in ("file", "http", "ftp", "data"):
            self.assertNotIn(forbidden_scheme, opener.handle_open)

        for bad_url in (
            "file:///etc/passwd",
            "http://stooq.com/q/d/l/?s=spy.us&i=d",
            "ftp://stooq.com/data.csv",
            "data:text/plain,hello",
        ):
            with self.subTest(url=bad_url):
                with self.assertRaises(urllib.error.URLError):
                    opener.open(bad_url)

    def test_fetch_falls_back_on_blocked_redirect_or_disallowed_final_url(self) -> None:
        # Case 1: redirect handler raises URLError
        fake_opener = mock.MagicMock()
        fake_opener.open.side_effect = urllib.error.URLError("Blocked disallowed host")
        with mock.patch.object(mf, "build_safe_stooq_opener", return_value=fake_opener):
            df, src = mf.fetch_stooq_ohlcv("spy.us", allow_network=True, fallback_n_steps=60, seed=11)
        self.assertEqual(src, "synthetic_fallback")
        self.assertEqual(len(df), 60)

        # Case 2: response reports a disallowed final URL
        bad_resp = _MockResponse(
            b"Date,Open,High,Low,Close,Volume\n2024-01-02,1,2,0.5,1.5,100\n",
            url="https://evil.com/fake.csv",
        )
        fake_opener2 = mock.MagicMock()
        fake_opener2.open.return_value = bad_resp
        with mock.patch.object(mf, "build_safe_stooq_opener", return_value=fake_opener2):
            df2, src2 = mf.fetch_stooq_ohlcv("spy.us", allow_network=True, fallback_n_steps=60, seed=11)
        self.assertEqual(src2, "synthetic_fallback")
        self.assertEqual(len(df2), 60)


class TestBoundedResponseReads(unittest.TestCase):
    """Verify strict response byte cap prevents memory exhaustion."""

    def test_read_bounded_response_accepts_within_limit(self) -> None:
        stream = _TrackingStream(total_size=1024, fill_byte=b"x")
        data = mf.read_bounded_response(stream, max_bytes=1024)
        self.assertEqual(len(data), 1024)
        self.assertEqual(stream.bytes_read, 1024)

    def test_read_bounded_response_rejects_oversized_stream_without_exhausting_memory(self) -> None:
        limit = 1024
        huge_stream = _TrackingStream(total_size=50 * 1024 * 1024, fill_byte=b"Z")
        with self.assertRaises(ValueError):
            mf.read_bounded_response(huge_stream, max_bytes=limit)
        # Must stop immediately at max_bytes + 1 rather than reading the 50 MiB stream
        self.assertLessEqual(huge_stream.bytes_read, limit + 1)

    def test_read_bounded_response_rejects_oversized_content_length_before_reading(self) -> None:
        stream = _TrackingStream(
            total_size=100,
            headers={"Content-Length": str(mf.MAX_CSV_BYTES + 1)},
        )
        with self.assertRaises(ValueError):
            mf.read_bounded_response(stream, max_bytes=mf.MAX_CSV_BYTES)
        self.assertEqual(stream.read_calls, 0)
        self.assertEqual(stream.bytes_read, 0)

    def test_fetch_stooq_ohlcv_falls_back_on_oversized_payload_and_parses_valid_csv(self) -> None:
        oversized = _TrackingStream(total_size=mf.MAX_CSV_BYTES + 4096)
        fake_opener = mock.MagicMock()
        fake_opener.open.return_value = oversized
        with mock.patch.object(mf, "build_safe_stooq_opener", return_value=fake_opener):
            df, src = mf.fetch_stooq_ohlcv("spy.us", allow_network=True, fallback_n_steps=50, seed=42)
        self.assertEqual(src, "synthetic_fallback")
        self.assertEqual(len(df), 50)
        self.assertLessEqual(oversized.bytes_read, mf.MAX_CSV_BYTES + 1)

        # Valid bounded CSV response still succeeds cleanly
        rows = ["Date,Open,High,Low,Close,Volume"]
        for i in range(1, 31):
            rows.append(f"2024-01-{i:02d},100.0,101.0,99.0,100.5,1000000")
        valid_resp = _MockResponse("\n".join(rows).encode("utf-8"))
        fake_opener_ok = mock.MagicMock()
        fake_opener_ok.open.return_value = valid_resp
        with mock.patch.object(mf, "build_safe_stooq_opener", return_value=fake_opener_ok):
            df_ok, src_ok = mf.fetch_stooq_ohlcv("spy.us", allow_network=True)
        self.assertEqual(src_ok, "stooq")
        self.assertEqual(len(df_ok), 30)

    def test_universe_loader_falls_back_on_oversized_response(self) -> None:
        small_basket = {sector: ["aapl"] for sector in universe_mod.SECTORS}
        fake_opener = mock.MagicMock()
        fake_opener.open.side_effect = lambda req, timeout=4.0: _TrackingStream(
            total_size=mf.MAX_CSV_BYTES + 2048
        )
        with (
            mock.patch.dict(universe_mod.STOOQ_BASKET, small_basket, clear=True),
            mock.patch.object(universe_mod, "build_safe_stooq_opener", return_value=fake_opener),
        ):
            panel = universe_mod.load_stooq_universe(n_days=200, min_assets=1, fallback_seed=9)
        self.assertEqual(panel.source, "calibrated_synthetic_panel")
        self.assertEqual(panel.returns.shape, (200, 80))


class TestPDFPrivacyAndMetadata(unittest.TestCase):
    """Verify generated PDF report contains no personal usernames or local paths."""

    SENSITIVE_PATTERNS = (
        re.compile(rb"[A-Za-z]:\\Users\\", re.IGNORECASE),
        re.compile(rb"[A-Za-z]:/Users/", re.IGNORECASE),
        re.compile(rb"/Users/[A-Za-z0-9._-]+", re.IGNORECASE),
        re.compile(rb"/home/[A-Za-z0-9._-]+", re.IGNORECASE),
        re.compile(rb"AppData[\\/]Local", re.IGNORECASE),
        re.compile(rb"[\\/]\.t3[\\/]", re.IGNORECASE),
    )

    def _runtime_sensitive_patterns(self) -> tuple[re.Pattern[bytes], ...]:
        """Include the active OS username dynamically without hardcoding PII."""
        patterns = list(self.SENSITIVE_PATTERNS)
        try:
            user = getpass.getuser().strip()
        except Exception:
            user = ""
        if len(user) >= 3 and user.lower() not in {"root", "user", "runner", "admin"}:
            patterns.append(re.compile(re.escape(user.encode("utf-8")), re.IGNORECASE))
        return tuple(patterns)

    def test_capstone_pdf_metadata_and_text_have_no_privacy_leaks(self) -> None:
        self.assertTrue(PDF_REPORT_PATH.exists(), f"Expected PDF report at {PDF_REPORT_PATH}")
        raw_pdf = PDF_REPORT_PATH.read_bytes()
        self.assertTrue(raw_pdf.startswith(b"%PDF-"))

        # Check PDF Info dictionary metadata
        info_match = re.search(rb"<<[^>]*?/Author.*?>>", raw_pdf, re.DOTALL)
        self.assertIsNotNone(info_match, "PDF Info metadata dictionary not found")
        assert info_match is not None
        info_bytes = info_match.group(0)
        self.assertIn(b"/Author (QuantPath Research Lab)", info_bytes)

        patterns = self._runtime_sensitive_patterns()
        for pat in patterns:
            self.assertIsNone(
                pat.search(info_bytes),
                f"Sensitive pattern {pat.pattern!r} leaked in PDF metadata",
            )

        # Decode all compressed text/content streams (ASCII85 + FlateDecode or raw Flate)
        streams = re.findall(rb"stream[\r\n]+(.*?)[\r\n]*endstream", raw_pdf, re.DOTALL)
        self.assertGreater(len(streams), 0, "Expected at least one content stream in PDF")

        extracted_chunks: list[bytes] = []
        for s in streams:
            decoded: bytes | None = None
            try:
                decoded = zlib.decompress(base64.a85decode(s.strip(), adobe=True))
            except Exception:
                try:
                    decoded = zlib.decompress(s.strip())
                except Exception:
                    decoded = None
            if decoded is not None and (b"BT" in decoded or b"Tj" in decoded or b"TJ" in decoded):
                extracted_chunks.append(decoded)

        self.assertGreater(len(extracted_chunks), 0, "Expected decoded text streams in PDF")
        extracted_text = b"\n".join(extracted_chunks)
        for pat in patterns:
            self.assertIsNone(
                pat.search(extracted_text),
                f"Sensitive pattern {pat.pattern!r} leaked in PDF text streams",
            )


class TestStaticCodeSecurityAudit(unittest.TestCase):
    """Static AST + regex verification over all Python files in quantlab/."""

    FORBIDDEN_BUILTINS = frozenset({"eval", "exec", "compile", "__import__"})
    FORBIDDEN_DOTTED_CALLS = frozenset(
        {
            ("os", "system"),
            ("os", "popen"),
            ("pickle", "loads"),
            ("pickle", "load"),
            ("marshal", "loads"),
            ("marshal", "load"),
            ("urllib.request", "urlopen"),
            ("request", "urlopen"),
        }
    )
    SUBPROCESS_FUNCS = frozenset({"Popen", "run", "call", "check_output", "check_call"})

    def test_ast_zero_dangerous_calls_across_quantlab(self) -> None:
        py_files = sorted(QUANTLAB_ROOT.rglob("*.py"))
        self.assertGreater(len(py_files), 10)

        violations: list[str] = []
        for path in py_files:
            source = path.read_text(encoding="utf-8")
            tree = ast.parse(source, filename=str(path))
            for node in ast.walk(tree):
                if not isinstance(node, ast.Call):
                    continue
                if isinstance(node.func, ast.Name) and node.func.id in self.FORBIDDEN_BUILTINS:
                    violations.append(f"{path}:{node.lineno}: forbidden call {node.func.id}()")
                elif isinstance(node.func, ast.Attribute):
                    attr = node.func.attr
                    qualifier = self._resolve_qualifier(node.func.value)
                    if (qualifier, attr) in self.FORBIDDEN_DOTTED_CALLS or attr == "urlopen":
                        violations.append(f"{path}:{node.lineno}: forbidden call {qualifier}.{attr}()")
                    if attr in self.SUBPROCESS_FUNCS:
                        for kw in node.keywords:
                            if (
                                kw.arg == "shell"
                                and isinstance(kw.value, ast.Constant)
                                and kw.value.value is True
                            ):
                                violations.append(
                                    f"{path}:{node.lineno}: subprocess.{attr}(..., shell=True)"
                                )

        self.assertEqual(violations, [], "Security AST violations found:\n" + "\n".join(violations))

    def test_regex_zero_dangerous_patterns_in_production_code(self) -> None:
        this_file = Path(__file__).resolve()
        dangerous_re = re.compile(
            r"\b(?:eval|exec|os\.system|pickle\.loads?|urllib\.request\.urlopen)\s*\("
            r"|\bsubprocess\.[A-Za-z_]+\([^)]*shell\s*=\s*True"
        )
        violations: list[str] = []
        for path in sorted(QUANTLAB_ROOT.rglob("*.py")):
            if path.resolve() == this_file:
                continue
            for lineno, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
                stripped = line.strip()
                if stripped.startswith("#"):
                    continue
                if dangerous_re.search(line):
                    violations.append(f"{path}:{lineno}: {stripped}")

        self.assertEqual(violations, [], "Security regex violations found:\n" + "\n".join(violations))

    @staticmethod
    def _resolve_qualifier(expr: ast.expr) -> str:
        parts: list[str] = []
        cur: ast.expr | None = expr
        while isinstance(cur, ast.Attribute):
            parts.append(cur.attr)
            cur = cur.value
        if isinstance(cur, ast.Name):
            parts.append(cur.id)
        return ".".join(reversed(parts))


if __name__ == "__main__":
    unittest.main()
