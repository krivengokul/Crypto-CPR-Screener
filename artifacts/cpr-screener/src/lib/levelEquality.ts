/** Two CPR levels count as the same line when they differ by <= 0.001% (relative). */
export const LEVEL_EQUALITY_TOLERANCE = 0.00001;

export function sameLevel(a: number, b: number): boolean {
  return Math.abs(a - b) <= Math.max(Math.abs(a), Math.abs(b)) * LEVEL_EQUALITY_TOLERANCE;
}

/** lower <= v <= upper, treating a value equal (within tolerance) to a boundary as inside. */
export function inBandTolerant(v: number, lower: number, upper: number): boolean {
  return (v >= lower || sameLevel(v, lower)) && (v <= upper || sameLevel(v, upper));
}

/** lower < v < upper strictly, where a value equal to a boundary is NOT strictly between. */
export function strictlyBetweenTolerant(v: number, lower: number, upper: number): boolean {
  return v > lower && v < upper && !sameLevel(v, lower) && !sameLevel(v, upper);
}
