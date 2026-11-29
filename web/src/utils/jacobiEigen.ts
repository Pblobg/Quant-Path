/**
 * Exact real symmetric eigenvalue solver via classical Jacobi rotations,
 * plus linear algebra helpers for RMT correlation cleaning and portfolio optimization.
 */

export interface EigenDecomposition {
  /** Eigenvalues sorted descending: lambda_0 >= lambda_1 >= ... >= lambda_{n-1}. */
  eigenvalues: number[];
  /** Orthonormal eigenvectors: column k (eigenvectors[i][k]) corresponds to eigenvalues[k]. */
  eigenvectors: number[][];
  /** Number of Jacobi rotations performed. */
  rotations: number;
}

/**
 * Computes exact eigenvalues and orthonormal eigenvectors of a real symmetric N x N matrix
 * using Jacobi eigenvalue rotations. Reliable and fast for N <= 80 in the browser.
 */
export function jacobiEigen(
  matrix: number[][],
  maxSweeps = 60,
  tol = 1e-10
): EigenDecomposition {
  const n = matrix.length;
  if (n === 0) return { eigenvalues: [], eigenvectors: [], rotations: 0 };

  // Clone and symmetrize input matrix
  const A: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => 0.5 * (matrix[i][j] + matrix[j][i]))
  );

  // Initialize eigenvectors V = I
  const V: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))
  );

  let rotations = 0;

  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let maxOffDiag = 0;

    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        const apq = A[p][q];
        const absApq = Math.abs(apq);
        if (absApq > maxOffDiag) maxOffDiag = absApq;
        if (absApq <= tol) continue;

        const app = A[p][p];
        const aqq = A[q][q];
        const tau = (aqq - app) / (2 * apq);
        const t =
          tau >= 0
            ? 1 / (tau + Math.sqrt(1 + tau * tau))
            : -1 / (-tau + Math.sqrt(1 + tau * tau));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = t * c;

        // Update diagonal elements
        A[p][p] = app - t * apq;
        A[q][q] = aqq + t * apq;
        A[p][q] = 0;
        A[q][p] = 0;

        // Update remaining entries in rows/columns p and q
        for (let r = 0; r < n; r++) {
          if (r === p || r === q) continue;
          const arp = A[r][p];
          const arq = A[r][q];
          const newRp = c * arp - s * arq;
          const newRq = s * arp + c * arq;
          A[r][p] = newRp;
          A[p][r] = newRp;
          A[r][q] = newRq;
          A[q][r] = newRq;
        }

        // Accumulate eigenvectors
        for (let r = 0; r < n; r++) {
          const vrp = V[r][p];
          const vrq = V[r][q];
          V[r][p] = c * vrp - s * vrq;
          V[r][q] = s * vrp + c * vrq;
        }

        rotations++;
      }
    }

    if (maxOffDiag <= tol) break;
  }

  // Sort eigenvalues descending and reorder eigenvector columns
  const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => A[b][b] - A[a][a]);
  const eigenvalues = idx.map((i) => A[i][i]);
  const eigenvectors: number[][] = Array.from({ length: n }, (_, row) =>
    idx.map((col) => V[row][col])
  );

  return { eigenvalues, eigenvectors, rotations };
}

/**
 * Reconstructs a symmetric matrix V * diag(eigenvalues) * V^T
 * and optionally re-normalizes diagonal to 1 (for correlation matrices).
 */
export function reconstructSymmetric(
  eigenvalues: number[],
  eigenvectors: number[][],
  normalizeCorrelation = true
): number[][] {
  const n = eigenvalues.length;
  const out: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));

  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      let sum = 0;
      for (let k = 0; k < n; k++) {
        sum += eigenvectors[i][k] * eigenvalues[k] * eigenvectors[j][k];
      }
      out[i][j] = sum;
      out[j][i] = sum;
    }
  }

  if (normalizeCorrelation) {
    const invDiag = new Array<number>(n);
    for (let i = 0; i < n; i++) {
      invDiag[i] = 1 / Math.sqrt(Math.max(out[i][i], 1e-12));
    }
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        out[i][j] = i === j ? 1 : out[i][j] * invDiag[i] * invDiag[j];
      }
    }
  }

  return out;
}

/** Solves A x = b via Gaussian elimination with partial pivoting. */
export function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M: number[][] = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(M[col][col]);
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(M[row][col]);
      if (val > maxAbs) {
        maxAbs = val;
        pivotRow = row;
      }
    }
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }

    const pivot = Math.abs(M[col][col]) < 1e-12 ? (M[col][col] >= 0 ? 1e-12 : -1e-12) : M[col][col];
    for (let row = col + 1; row < n; row++) {
      const factor = M[row][col] / pivot;
      for (let k = col; k <= n; k++) {
        M[row][k] -= factor * M[col][k];
      }
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let row = n - 1; row >= 0; row--) {
    let sum = M[row][n];
    for (let col = row + 1; col < n; col++) {
      sum -= M[row][col] * x[col];
    }
    const diag = Math.abs(M[row][row]) < 1e-12 ? 1e-12 : M[row][row];
    x[row] = sum / diag;
  }

  return x;
}

/**
 * Computes sample correlation matrix from an N x T matrix of asset returns (rows = assets, cols = time).
 */
export function sampleCorrelationMatrix(returnsByAsset: number[][]): {
  corr: number[][];
  stds: number[];
} {
  const n = returnsByAsset.length;
  const T = n > 0 ? returnsByAsset[0].length : 0;
  const means = new Array<number>(n).fill(0);
  const stds = new Array<number>(n).fill(1);

  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let t = 0; t < T; t++) s += returnsByAsset[i][t];
    means[i] = s / Math.max(T, 1);

    let v = 0;
    for (let t = 0; t < T; t++) {
      const d = returnsByAsset[i][t] - means[i];
      v += d * d;
    }
    stds[i] = Math.sqrt(Math.max(v / Math.max(T - 1, 1), 1e-12));
  }

  const corr: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) {
    corr[i][i] = 1;
    for (let j = i + 1; j < n; j++) {
      let cov = 0;
      for (let t = 0; t < T; t++) {
        cov += (returnsByAsset[i][t] - means[i]) * (returnsByAsset[j][t] - means[j]);
      }
      const c = cov / (Math.max(T - 1, 1) * stds[i] * stds[j]);
      const clamped = Math.max(-0.99999, Math.min(0.99999, c));
      corr[i][j] = clamped;
      corr[j][i] = clamped;
    }
  }

  return { corr, stds };
}
