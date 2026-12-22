/** Keep phone fields numeric: digits only, optional leading +. */
export function sanitizePhoneInput(value: string): string {
  const raw = value ?? "";
  const western = raw
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 1776));
  const hasPlus = western.trimStart().startsWith("+");
  const digits = western.replace(/\D/g, "");
  return hasPlus ? `+${digits}` : digits;
}
