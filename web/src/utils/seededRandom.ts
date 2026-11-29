/**
 * Deterministic PRNG and statistical distribution samplers for live simulations.
 */

export type Rng = () => number;

/** Mulberry32 fast, reproducible 32-bit PRNG returning values in [0, 1). */
export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard Normal N(0, 1) via Box-Muller transform. */
export function randn(rng: Rng): number {
  let u1 = rng();
  let u2 = rng();
  while (u1 <= 1e-12) u1 = rng();
  while (u2 <= 1e-12) u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

/** Gamma(shape, scale=1) via Marsaglia and Tsang's method (valid for any shape > 0). */
export function randGamma(rng: Rng, shape: number): number {
  if (shape <= 0) return 0;
  if (shape < 1) {
    const u = Math.max(rng(), 1e-12);
    return randGamma(rng, shape + 1) * Math.pow(u, 1 / shape);
  }
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x = 0;
    let v = 0;
    do {
      x = randn(rng);
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = rng();
    if (u < 1 - 0.0331 * x * x * x * x) return d * v;
    if (Math.log(Math.max(u, 1e-12)) < 0.5 * x * x + d * (1 - v + Math.log(v))) {
      return d * v;
    }
  }
}

/**
 * Student-t(nu) sample. When `unitVariance` is true and nu > 2,
 * scales by sqrt((nu - 2) / nu) so Var(X) = 1.
 */
export function randStudentT(rng: Rng, nu: number, unitVariance = true): number {
  if (nu >= 80) return randn(rng);
  const z = randn(rng);
  const chiSq = 2 * randGamma(rng, nu / 2);
  const t = z / Math.sqrt(Math.max(chiSq / nu, 1e-12));
  if (unitVariance && nu > 2.05) {
    return t * Math.sqrt((nu - 2) / nu);
  }
  return t;
}

/** Poisson(lambda) sample. */
export function randPoisson(rng: Rng, lambda: number): number {
  if (lambda <= 0) return 0;
  if (lambda < 30) {
    const L = Math.exp(-lambda);
    let k = 0;
    let p = 1;
    do {
      k++;
      p *= rng();
    } while (p > L);
    return k - 1;
  }
  // Normal approximation for large lambda
  return Math.max(0, Math.round(lambda + Math.sqrt(lambda) * randn(rng)));
}

/** Standard Normal PDF. */
export function normalPdf(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

/** Standard Normal CDF (Abramowitz & Stegun 7.1.26, max error < 1.5e-7). */
export function normalCdf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const absX = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * absX);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const erf = 1 - (((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t) * Math.exp(-absX * absX);
  return 0.5 * (1 + sign * erf);
}
