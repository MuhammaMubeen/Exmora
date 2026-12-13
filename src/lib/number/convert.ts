/**
 * BYTEFORGE — radix conversion engine (Module 01, part 1).
 *
 * Pure, deterministic and dependency free. All four supported bases
 * (2 / 8 / 10 / 16) convert in both directions, with optional sign and
 * fractional part. `conversionSteps` reproduces the exact textbook
 * algorithm so the UI can show *how* the answer was produced.
 */

export type Base = 2 | 8 | 10 | 16;

export const BASES: Base[] = [2, 8, 10, 16];
export const BASE_NAME: Record<Base, string> = {
  2: "Binary",
  8: "Octal",
  10: "Decimal",
  16: "Hexadecimal",
};
export const BASE_SUBSCRIPT: Record<Base, string> = { 2: "₂", 8: "₈", 10: "₁₀", 16: "₁₆" };
const DIGITS = "0123456789ABCDEF";

/** A value in an arbitrary radix: sign + integer part + fractional part. */
export type RadixValue = {
  negative: boolean;
  int: bigint;
  frac: bigint;
  fracDigits: number;
};

export type ParseResult = { ok: true; value: RadixValue; normalized: string } | { ok: false; error: string };

export type Step = { n: number; title: string; detail: string };

const MAX_FRAC_DIGITS = 24;
const ZERO = 0n;
const ONE = 1n;

function digitValue(ch: string): number {
  return DIGITS.indexOf(ch.toUpperCase());
}

/** Validates a raw digit string (no sign, no radix point) against a base. */
export function validateDigits(text: string, base: Base): { ok: true } | { ok: false; error: string } {
  if (text.length === 0) return { ok: false, error: "Input is empty." };
  for (let i = 0; i < text.length; i++) {
    const d = digitValue(text[i]);
    if (d < 0) {
      return {
        ok: false,
        error: `Character "${text[i]}" at position ${i + 1} is not a valid ${BASE_NAME[base].toLowerCase()} digit.`,
      };
    }
    if (d >= base) {
      return {
        ok: false,
        error: `Digit "${text[i]}" at position ${i + 1} is illegal in base ${base} — the largest digit is "${DIGITS[base - 1]}".`,
      };
    }
  }
  return { ok: true };
}

/** Parses "+1011.01" style text in the selected base (0b/0o/0x prefixes allowed). */
export function parseRadix(input: string, base: Base): ParseResult {
  let text = (input ?? "").trim().toUpperCase().replace(/\s+/g, "");
  if (!text) return { ok: false, error: "Enter a value to convert." };

  let negative = false;
  if (text[0] === "+" || text[0] === "-") {
    negative = text[0] === "-";
    text = text.slice(1);
  }

  const prefixed = /^(0[BOX])(.+)$/.exec(text);
  if (prefixed) {
    const declared = prefixed[1] === "0B" ? 2 : prefixed[1] === "0O" ? 8 : 16;
    if (declared !== base) {
      return { ok: false, error: `Prefix ${prefixed[1]} declares base ${declared}, but base ${base} is selected.` };
    }
    text = prefixed[2];
  }
  if (!text) return { ok: false, error: "Missing digits after the sign." };
  if ((text.match(/\./g) ?? []).length > 1) {
    return { ok: false, error: "A value may contain only one radix point '.'." };
  }

  const [intRaw = "", fracRaw = ""] = text.split(".");
  const hasFrac = text.includes(".");
  const intPart = intRaw || "0";
  const check = validateDigits(intPart + fracRaw, base);
  if (!check.ok) return check;

  let int = ZERO;
  for (const ch of intPart) int = int * BigInt(base) + BigInt(digitValue(ch));

  let frac = ZERO;
  let fracDigits = 0;
  if (hasFrac && fracRaw) {
    const usable = fracRaw.slice(0, MAX_FRAC_DIGITS);
    fracDigits = usable.length;
    for (const ch of usable) frac = frac * BigInt(base) + BigInt(digitValue(ch));
  }

  const value: RadixValue = {
    negative: negative && (int !== ZERO || frac !== ZERO),
    int,
    frac,
    fracDigits,
  };
  return { ok: true, value, normalized: formatRadix(value, base) };
}

/** RadixValue → digit text in `base`. */
export function formatRadix(v: RadixValue, base: Base): string {
  const b = BigInt(base);
  let out = "";
  let n = v.int;
  if (n === ZERO) out = "0";
  else {
    while (n > ZERO) {
      out = DIGITS[Number(n % b)] + out;
      n /= b;
    }
  }
  if (v.fracDigits > 0) {
    // fraction: f / b^d expanded in `base` (exact, bounded digits)
    let num = v.frac;
    const den = b ** BigInt(v.fracDigits);
    let frac = "";
    for (let i = 0; i < MAX_FRAC_DIGITS && num !== ZERO; i++) {
      num *= b;
      frac += DIGITS[Number(num / den)];
      num %= den;
    }
    if (frac) out += "." + frac;
  }
  return (v.negative ? "-" : "") + out;
}

/** Exact decimal text for a RadixValue expressed in `base`. */
export function toDecimalText(v: RadixValue, base: Base): string {
  const b = BigInt(base);
  let int = ZERO;
  const intDigits = formatRadix({ negative: false, int: v.int, frac: ZERO, fracDigits: 0 }, base);
  // interpret the digits in their own radix, accumulating in base 10
  for (const ch of intDigits) int = int * b + BigInt(digitValue(ch));

  let fracText = "";
  if (v.fracDigits > 0) {
    let num = v.frac;
    const den = b ** BigInt(v.fracDigits);
    for (let i = 0; i < MAX_FRAC_DIGITS && num !== ZERO; i++) {
      num *= 10n;
      fracText += DIGITS[Number(num / den)];
      num %= den;
    }
    fracText = fracText.replace(/0+$/, "");
  }
  return (v.negative ? "-" : "") + int.toString(10) + (fracText ? "." + fracText : "");
}

/** Base-N value (already parsed) → target base. */
export function convertFromDecimal(v: RadixValue, to: Base): RadixValue {
  if (to === 10) return v;
  const b = BigInt(to);
  let n = v.int;
  let out = "";
  let acc = ZERO; // numeric value of the digit string, in base `to`
  let weight = ONE;
  if (n === ZERO) out = "0";
  while (n > ZERO) {
    const d = n % b;
    out = DIGITS[Number(d)] + out;
    acc += d * weight;
    weight *= b;
    n /= b;
  }

  let frac = ZERO;
  let fracDigits = 0;
  if (v.fracDigits > 0) {
    let num = v.frac;
    const den = 10n ** BigInt(v.fracDigits);
    const digits: string[] = [];
    for (let i = 0; i < MAX_FRAC_DIGITS && num !== ZERO; i++) {
      num *= b;
      digits.push(DIGITS[Number(num / den)]);
      num %= den;
    }
    fracDigits = digits.length;
    frac = digits.reduce((acc, d) => acc * b + BigInt(digitValue(d)), ZERO);
  }
  return { negative: v.negative && (acc !== ZERO || frac !== ZERO), int: acc, frac, fracDigits };
}

/** Converts raw text from one base to another; returns target-base text. */
export function convertRadix(input: string, from: Base, to: Base): ParseResult {
  const parsed = parseRadix(input, from);
  if (!parsed.ok) return parsed;
  if (from === to) return parsed;
  if (from === 10) {
    const out = convertFromDecimal(parsed.value, to);
    return { ok: true, value: out, normalized: formatRadix(out, to) };
  }
  const inBase10 = parseRadix(toDecimalText(parsed.value, from), 10);
  if (!inBase10.ok) return inBase10;
  const out = convertFromDecimal(inBase10.value, to);
  return { ok: true, value: out, normalized: formatRadix(out, to) };
}

/* ------------------------------------------------------------------ */
/* Step-by-step explanation                                            */
/* ------------------------------------------------------------------ */

/** Positional (Horner) expansion: digits → value, one line per digit. */
function stepsToDecimal(v: RadixValue, from: Base): Step[] {
  const b = BigInt(from);
  const digits = formatRadix({ ...v, frac: ZERO, fracDigits: 0, negative: false }, from);
  const steps: Step[] = [];
  let acc = ZERO;
  const detail: string[] = [];
  for (let i = 0; i < digits.length; i++) {
    acc = acc * b + BigInt(digitValue(digits[i]));
    detail.push(`${digits[i]}×${from}^${digits.length - 1 - i}`);
  }
  steps.push({
    n: 1,
    title: "Positional expansion",
    detail:
      `${digits.split("").map((d, i) => `${d}·${from}^${digits.length - 1 - i}`).join(" + ")} = ${acc.toString(10)}` +
      (detail.length ? `   [accumulate: ${detail.join(", ")}]` : ""),
  });
  if (v.fracDigits > 0) {
    steps.push({
      n: 2,
      title: "Fractional part",
      detail: `Fraction ${formatRadix(v, from).split(".")[1] ?? ""} is expanded digit by digit (×${from} each step), giving ${toDecimalText({ ...v, negative: false }, 10).split(".")[1] ?? "0"} in decimal.`,
    });
  }
  return steps;
}

/** Repeated division by the target base (classic textbook method). */
function stepsFromDecimal(v: RadixValue, to: Base): Step[] {
  const b = BigInt(to);
  const steps: Step[] = [];
  let n = v.int;
  const rows: string[] = [];
  if (n === ZERO) rows.push("0 ÷ " + to + " = 0 remainder 0");
  while (n > ZERO) {
    rows.push(`${n.toString(10)} ÷ ${to} = ${(n / b).toString(10)} remainder ${Number(n % b)}  →  digit ${DIGITS[Number(n % b)]}`);
    n /= b;
  }
  steps.push({
    n: 1,
    title: `Repeated division by ${to}`,
    detail: rows.join("\n"),
  });
  steps.push({
    n: 2,
    title: "Read remainders bottom → top",
    detail: `Quotient digits read from last remainder to first give ${formatRadix({ negative: false, int: v.int, frac: ZERO, fracDigits: 0 }, to)}${to === 10 ? "" : BASE_SUBSCRIPT[to]}.`,
  });
  if (v.fracDigits > 0) {
    steps.push({
      n: 3,
      title: "Fractional part (repeated multiplication)",
      detail: `Multiply the fraction by ${to} repeatedly; integer parts of each product are the fractional digits.`,
    });
  }
  return steps;
}

/** 2 → 8 / 16 grouping shortcut. */
function stepsGrouping(v: RadixValue, to: 8 | 16): Step[] {
  const groupSize = to === 8 ? 3 : 4;
  const bin = formatRadix({ negative: false, int: v.int, frac: ZERO, fracDigits: 0 }, 2);
  const padded = bin.length % groupSize === 0 ? bin : "0".repeat(groupSize - (bin.length % groupSize)) + bin;
  const groups: string[] = [];
  for (let i = 0; i < padded.length; i += groupSize) {
    const g = padded.slice(i, i + groupSize);
    groups.push(`${g}₂ = ${parseInt(g, 2).toString(to).toUpperCase()}`);
  }
  return [
    {
      n: 1,
      title: `Pad to ${groupSize}-bit groups`,
      detail: `${bin}₂  →  ${padded}₂`,
    },
    { n: 2, title: "Group and evaluate each group", detail: groups.join("\n") },
    {
      n: 3,
      title: "Concatenate",
      detail: `${formatRadix({ negative: false, int: v.int, frac: ZERO, fracDigits: 0 }, to)}${BASE_SUBSCRIPT[to]}`,
    },
  ];
}

/**
 * Ordered, human-readable conversion steps from base `from` to base `to`.
 * Routing:  X→10 positional ; 10→X repeated division ;
 *           2→8/16 grouping ; everything else routed through base 10.
 */
export function conversionSteps(input: string, from: Base, to: Base): { steps: Step[]; route: string; output: string } {
  const parsed = parseRadix(input, from);
  if (!parsed.ok) return { steps: [], route: parsed.error, output: "" };
  const v = parsed.value;

  if (from === to) {
    return {
      route: `Value already expressed in ${BASE_NAME[to]}.`,
      steps: [{ n: 1, title: "No conversion needed", detail: `${parsed.normalized}${BASE_SUBSCRIPT[to]}` }],
      output: parsed.normalized,
    };
  }

  const out = convertRadix(input, from, to);
  const output = out.ok ? out.normalized : "";

  if (from === 2 && (to === 8 || to === 16)) {
    return { route: "Direct grouping (binary → octal/hexadecimal)", steps: stepsGrouping(v, to), output };
  }
  if (from === 10) {
    return { route: "Repeated division by the target base", steps: stepsFromDecimal(v, to), output };
  }
  if (to === 10) {
    return { route: "Positional expansion in base 10", steps: stepsToDecimal(v, from), output };
  }
  // 8/16 → 2, 8 ↔ 16 : route through decimal
  return {
    route: `Routed through base 10: ${BASE_NAME[from]} → Decimal → ${BASE_NAME[to]}`,
    steps: [
      ...stepsToDecimal(v, from),
      ...stepsFromDecimal(
        parseRadix(toDecimalText(v, from), 10).ok
          ? (parseRadix(toDecimalText(v, from), 10) as { ok: true; value: RadixValue }).value
          : v,
        to
      ).map((s) => ({ ...s, n: s.n + 10 })),
    ],
    output,
  };
}

/** Place-value table for the integer part of a value. */
export function placeValues(text: string, base: Base): { digit: string; power: number; weight: string; contribution: string }[] {
  const p = parseRadix(text, base);
  if (!p.ok) return [];
  const digits = formatRadix({ ...p.value, frac: ZERO, fracDigits: 0, negative: false }, base);
  const out: { digit: string; power: number; weight: string; contribution: string }[] = [];
  for (let i = 0; i < digits.length; i++) {
    const power = digits.length - 1 - i;
    const weight = BigInt(base) ** BigInt(power);
    const d = BigInt(digitValue(digits[i]));
    out.push({
      digit: digits[i],
      power,
      weight: weight.toString(10),
      contribution: (d * weight).toString(10),
    });
  }
  return out;
}

/** Convenience: integer value of a parsed text (ignores fraction). */
export function intOf(text: string, base: Base): bigint | null {
  const p = parseRadix(text, base);
  return p.ok ? p.value.int : null;
}

export { ZERO, ONE };
