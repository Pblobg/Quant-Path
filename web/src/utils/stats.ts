/**
 * Quantitative statistics, regression, time-series diagnostics, and Black-Scholes primitives.
 */

import { normalCdf, normalPdf } from './seededRandom';
import { solveLinearSystem } from './jacobiEigen';

export function mean(xs: number[]): number {
  if (xs.length === 0) return 0;
  let s = 0;
  for (let i = 0; i < xs.length; i++) s += xs[i];
  return s / xs.length;
}

export function variance(xs: number[], ddof = 1): number {
  const n = xs.length;
  if (n <= ddof) return 0;
  const m = mean(xs);
  let s = 0;
  for (let i = 0; i < n; i++) {
    const d = xs[i] - m;
    s += d * d;
  }
  return s / (n - ddof);
}

export function std(xs: number[], ddof = 1): number {
  return Math.sqrt(Math.max(variance(xs, ddof), 0));
}

export function excessKurtosis(xs: number[]): number {
  const n = xs.length;
  if (n < 4) return 0;
  const m = mean(xs);
  let m2 = 0;
  let m4 = 0;
  for (let i = 0; i < n; i++) {
    const d = xs[i] - m;
    const d2 = d * d;
    m2 += d2;
    m4 += d2 * d2;
  }
  m2 /= n;
  m4 /= n;
  if (m2 < 1e-18) return 0;
  return m4 / (m2 * m2) - 3;
}

export function quantile(xs: number[], q: number): number {
  if (xs.length === 0) return 0;
  const sorted = [...xs].sort((a, b) => a - b);
  const clamped = Math.max(0, Math.min(1, q));
  const pos = clamped * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (pos - lo) * (sorted[hi] - sorted[lo]);
}

export function autocorrelation(xs: number[], maxLag: number): number[] {
  const n = xs.length;
  if (n < 2) return [1];
  const m = mean(xs);
  let denom = 0;
  for (let i = 0; i < n; i++) {
    const d = xs[i] - m;
    denom += d * d;
  }
  const acf: number[] = [1];
  for (let lag = 1; lag <= maxLag; lag++) {
    if (lag >= n || denom < 1e-18) {
      acf.push(0);
      continue;
    }
    let num = 0;
    for (let i = lag; i < n; i++) {
      num += (xs[i] - m) * (xs[i - lag] - m);
    }
    acf.push(num / denom);
  }
  return acf;
}

export function pearsonCorr(x: number[], y: number[]): number {
  const n = Math.min(x.length, y.length);
  if (n < 2) return 0;
  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) {
    mx += x[i];
    my += y[i];
  }
  mx /= n;
  my /= n;
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx;
    const dy = y[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const denom = Math.sqrt(dx2 * dy2);
  return denom < 1e-14 ? 0 : num / denom;
}

export function sharpeRatio(returns: number[], periodsPerYear = 252): number {
  if (returns.length < 2) return 0;
  const m = mean(returns);
  const s = std(returns, 1);
  if (s < 1e-12) return 0;
  return (m / s) * Math.sqrt(periodsPerYear);
}

export function maxDrawdownFromCumReturns(cumReturns: number[]): number {
  let peak = 1;
  let maxDd = 0;
  for (let i = 0; i < cumReturns.length; i++) {
    const eq = 1 + cumReturns[i];
    if (eq > peak) peak = eq;
    const dd = (eq - peak) / Math.max(peak, 1e-9);
    if (dd < maxDd) maxDd = dd;
  }
  return maxDd;
}

export interface HistogramResult {
  centers: number[];
  counts: number[];
  densities: number[];
  binWidth: number;
  min: number;
  max: number;
}

export function histogram(
  values: number[],
  nBins: number,
  minOverride?: number,
  maxOverride?: number
): HistogramResult {
  if (values.length === 0) {
    return { centers: [], counts: [], densities: [], binWidth: 1, min: 0, max: 1 };
  }
  let lo = minOverride ?? values[0];
  let hi = maxOverride ?? values[0];
  if (minOverride === undefined || maxOverride === undefined) {
    for (let i = 1; i < values.length; i++) {
      if (minOverride === undefined && values[i] < lo) lo = values[i];
      if (maxOverride === undefined && values[i] > hi) hi = values[i];
    }
  }
  if (hi <= lo) hi = lo + 1e-6;

  const binWidth = (hi - lo) / nBins;
  const counts = new Array<number>(nBins).fill(0);
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v < lo || v > hi) continue;
    const idx = Math.min(nBins - 1, Math.max(0, Math.floor((v - lo) / binWidth)));
    counts[idx]++;
  }
  const n = values.length;
  const centers = Array.from({ length: nBins }, (_, k) => lo + (k + 0.5) * binWidth);
  const densities = counts.map((c) => c / (n * binWidth));
  return { centers, counts, densities, binWidth, min: lo, max: hi };
}

/**
 * Ridge regression with unpenalized intercept:
 * Fits y ~ b0 + X w minimizing ||y - b0 - X w||^2 + lambda ||w||^2.
 */
export function fitRidge(
  X: number[][],
  y: number[],
  lambda: number
): { intercept: number; weights: number[] } {
  const n = X.length;
  if (n === 0) return { intercept: 0, weights: [] };
  const p = X[0].length;

  const xMean = new Array<number>(p).fill(0);
  let yMean = 0;
  for (let i = 0; i < n; i++) {
    yMean += y[i];
    for (let j = 0; j < p; j++) xMean[j] += X[i][j];
  }
  yMean /= n;
  for (let j = 0; j < p; j++) xMean[j] /= n;

  const XtX: number[][] = Array.from({ length: p }, () => new Array<number>(p).fill(0));
  const Xty = new Array<number>(p).fill(0);

  for (let i = 0; i < n; i++) {
    const yc = y[i] - yMean;
    for (let j = 0; j < p; j++) {
      const xij = X[i][j] - xMean[j];
      Xty[j] += xij * yc;
      for (let k = j; k < p; k++) {
        XtX[j][k] += xij * (X[i][k] - xMean[k]);
      }
    }
  }
  for (let j = 0; j < p; j++) {
    XtX[j][j] += Math.max(lambda, 1e-6);
    for (let k = j + 1; k < p; k++) {
      XtX[k][j] = XtX[j][k];
    }
  }

  const weights = solveLinearSystem(XtX, Xty);
  let dotMean = 0;
  for (let j = 0; j < p; j++) dotMean += xMean[j] * weights[j];
  const intercept = yMean - dotMean;

  return { intercept, weights };
}

export function predictRidge(
  X: number[][],
  model: { intercept: number; weights: number[] }
): number[] {
  return X.map((row) => {
    let s = model.intercept;
    for (let j = 0; j < model.weights.length; j++) {
      s += row[j] * model.weights[j];
    }
    return s;
  });
}

export interface BsCallResult {
  price: number;
  delta: number;
  gamma: number;
  vega: number;
}

/** Analytical Black-Scholes European Call price and Greeks. */
export function blackScholesCall(
  S: number,
  K: number,
  T: number,
  r: number,
  sigma: number
): BsCallResult {
  if (T <= 1e-9 || sigma <= 1e-9) {
    const discK = T > 0 ? K * Math.exp(-r * T) : K;
    const intrinsic = Math.max(S - discK, 0);
    return {
      price: intrinsic,
      delta: S > discK ? 1 : S < discK ? 0 : 0.5,
      gamma: 0,
      vega: 0,
    };
  }
  const sqrtT = Math.sqrt(T);
  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;
  const nd1 = normalCdf(d1);
  const nd2 = normalCdf(d2);
  const pdfD1 = normalPdf(d1);
  const disc = Math.exp(-r * T);

  return {
    price: S * nd1 - K * disc * nd2,
    delta: nd1,
    gamma: pdfD1 / (S * sigma * sqrtT),
    vega: S * pdfD1 * sqrtT,
  };
}
