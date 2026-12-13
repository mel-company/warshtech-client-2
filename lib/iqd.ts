/** Iraqi dinar cash step: 250 / 500 / 750 / 1000 (and multiples). */
export const IQD_STEP = 250;

/** Round to the nearest 250 IQD (ends with 000, 250, 500, or 750). */
export function roundIqd(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.round(amount / IQD_STEP) * IQD_STEP;
}

/**
 * Round a discounted price to the nearest IQD step, staying strictly
 * above `minExclusive` (e.g. cost) and below `maxExclusive` (e.g. sale).
 */
export function roundIqdDiscount(
  amount: number,
  opts?: { minExclusive?: number; maxExclusive?: number },
): number {
  let rounded = roundIqd(amount);

  if (
    opts?.maxExclusive != null &&
    Number.isFinite(opts.maxExclusive) &&
    rounded >= opts.maxExclusive
  ) {
    rounded = Math.floor((opts.maxExclusive - 1e-9) / IQD_STEP) * IQD_STEP;
  }

  if (
    opts?.minExclusive != null &&
    Number.isFinite(opts.minExclusive) &&
    rounded <= opts.minExclusive
  ) {
    rounded = Math.ceil((opts.minExclusive + 1e-9) / IQD_STEP) * IQD_STEP;
  }

  return Math.max(0, rounded);
}

/** Round toward the nearest step without going below `min`. */
export function roundIqdAtLeast(amount: number, min: number): number {
  const rounded = roundIqd(amount);
  if (rounded >= min) return rounded;
  return Math.ceil(min / IQD_STEP) * IQD_STEP;
}
