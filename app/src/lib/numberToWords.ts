// Convert a number to English words, in the "Rupees ... and xx / 100 Only" style
// used on Pakistani invoices.
//
// Supports values up to 999,999,999,999 (12 digits) — far beyond any sane
// invoice total. Uses standard Western place-naming (thousand / million / billion)
// rather than Indian (lakh / crore) because the sample PDF uses the Western style.

const ONES = [
  "", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
  "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen",
  "seventeen", "eighteen", "nineteen",
];
const TENS = [
  "", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety",
];

function under1000(n: number): string {
  if (n === 0) return "";
  if (n < 20)  return ONES[n];
  if (n < 100) {
    const t = Math.floor(n / 10);
    const o = n % 10;
    return TENS[t] + (o ? "-" + ONES[o] : "");
  }
  const h = Math.floor(n / 100);
  const r = n % 100;
  return ONES[h] + " hundred" + (r ? " " + under1000(r) : "");
}

const SCALES: { value: number; name: string }[] = [
  { value: 1_000_000_000, name: "billion" },
  { value: 1_000_000,     name: "million" },
  { value: 1_000,         name: "thousand" },
];

/** Whole-number to words. Returns "zero" for 0. */
export function intToWords(n: number): string {
  if (!Number.isFinite(n)) return "";
  n = Math.floor(Math.abs(n));
  if (n === 0) return "zero";

  const parts: string[] = [];
  for (const s of SCALES) {
    if (n >= s.value) {
      const q = Math.floor(n / s.value);
      parts.push(under1000(q) + " " + s.name);
      n %= s.value;
    }
  }
  if (n > 0) parts.push(under1000(n));
  return parts.join(" ").trim();
}

/**
 * Format a money amount as the sentence used on the printed invoice:
 *   "Rupees eighteen thousand eight hundred forty-four and xx / 100 Only."
 *
 * The paisa part is rendered as `xx / 100` when zero (matching the sample PDF)
 * and as the actual two-digit paisa when non-zero (e.g. `25 / 100`).
 */
export function amountInWords(value: number): string {
  if (!Number.isFinite(value)) return "";
  const whole = Math.floor(value);
  const paisa = Math.round((value - whole) * 100);
  const whWords = intToWords(whole);
  const head = whWords.charAt(0).toUpperCase() + whWords.slice(1);
  const paisaPart = paisa === 0 ? "xx / 100" : `${String(paisa).padStart(2, "0")} / 100`;
  return `--Rupees ${head} and ${paisaPart} Only.`;
}
