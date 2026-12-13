/**
 * BYTEFORGE — arithmetic & bitwise engine (Module 01, part 2).
 *
 * Ripple-carry addition, borrow-based subtraction, shift-and-add
 * multiplication and restoring division are all produced column by column
 * so the interface can animate carries / borrows bit by bit.
 * Signed encodings (sign-magnitude, ones' complement, twos' complement),
 * bitwise logic and shifts operate on configurable bit widths.
 */

import { formatRadix, type Base } from "./convert";

export type Bit = 0 | 1;

export function mask(v: number | bigint, width: number): bigint {
  const m = (1n << BigInt(width)) - 1n;
  return BigInt(v) & m;
}

export function bitAt(v: bigint, i: number): Bit {
  return Number((v >> BigInt(i)) & 1n) as Bit;
}

export function toBin(v: bigint, width: number): string {
  return mask(v, width).toString(2).padStart(width, "0");
}

export function toHex(v: bigint, width: number): string {
  const nibbles = Math.ceil(width / 4);
  return mask(v, width).toString(16).toUpperCase().padStart(nibbles, "0");
}

export function signedOf(v: number | bigint, width: number): bigint {
  const m = mask(v, width);
  return m >= 1n << BigInt(width - 1) ? m - (1n << BigInt(width)) : m;
}

/* ------------------------------------------------------------------ */
/* Addition                                                            */
/* ------------------------------------------------------------------ */

export type AddColumn = {
  pos: number; // 0 = least significant
  a: Bit;
  b: Bit;
  carryIn: Bit;
  sum: Bit;
  carryOut: Bit;
  label: string; // "1 + 1 + 1 = 1₁ carry 1"
};

export type AddResult = {
  a: bigint;
  b: bigint;
  width: number;
  columns: AddColumn[]; // LSB first
  result: bigint;
  carryOut: Bit;
  /** signed (two's complement) overflow — NOT the same as carry */
  overflow: boolean;
  zero: boolean;
  sign: boolean;
  signedA: bigint;
  signedB: bigint;
  signedResult: bigint;
  fitsUnsigned: boolean;
  fitsSigned: boolean;
};

export function addBits(a: number | bigint, b: number | bigint, width: number, carryIn = 0): AddResult {
  const A = mask(BigInt(a), width);
  const B = mask(BigInt(b), width);
  const columns: AddColumn[] = [];
  let carry: Bit = carryIn as Bit;
  let result = 0n;
  let carryOut: Bit = 0;

  for (let i = 0; i < width; i++) {
    const aBit = bitAt(A, i);
    const bBit = bitAt(B, i);
    const total = aBit + bBit + carry;
    const sum = (total % 2) as Bit;
    const nextCarry = (total >= 2 ? 1 : 0) as Bit;
    columns.push({
      pos: i,
      a: aBit,
      b: bBit,
      carryIn: carry,
      sum,
      carryOut: nextCarry,
      label:
        total === 3
          ? `1 + 1 + 1 = 11₂ → sum 1, carry 1`
          : total === 2
            ? `1 + 1 = 10₂ → sum 0, carry 1`
            : `${aBit} + ${bBit} + ${carry} = ${total} → sum ${total}, carry 0`,
    });
    result |= BigInt(sum) << BigInt(i);
    carry = nextCarry;
    carryOut = nextCarry;
  }

  const signedA = signedOf(A, width);
  const signedB = signedOf(B, width);
  const signedResult = signedOf(result, width);
  // two's-complement overflow = carry INTO the sign bit XOR carry OUT of it
  const carryIntoMsb = width > 1 ? columns[width - 2].carryOut : carryIn;
  const overflow = Boolean(carryIntoMsb) !== Boolean(carryOut);

  return {
    a: A,
    b: B,
    width,
    columns,
    result: mask(result, width),
    carryOut,
    overflow,
    zero: mask(result, width) === 0n,
    sign: bitAt(result, width - 1) === 1,
    signedA,
    signedB,
    signedResult,
    fitsUnsigned: A === BigInt(a) && B === BigInt(b),
    fitsSigned: signedResult === signedA + signedB,
  };
}

/* ------------------------------------------------------------------ */
/* Subtraction (borrow ripple, computed as a + two's-complement(b))     */
/* ------------------------------------------------------------------ */

export type SubColumn = {
  pos: number;
  a: Bit;
  b: Bit;
  borrowIn: Bit;
  diff: Bit;
  borrowOut: Bit;
  label: string;
};

export type SubResult = {
  a: bigint;
  b: bigint;
  width: number;
  columns: SubColumn[];
  result: bigint;
  borrowOut: Bit;
  overflow: boolean;
  zero: boolean;
  sign: boolean;
  signedA: bigint;
  signedB: bigint;
  signedResult: bigint;
  viaTwosComplement: string;
};

export function subBits(a: number | bigint, b: number | bigint, width: number): SubResult {
  const A = mask(BigInt(a), width);
  const B = mask(BigInt(b), width);
  const columns: SubColumn[] = [];
  let borrow: Bit = 0;
  let result = 0n;

  for (let i = 0; i < width; i++) {
    const aBit = bitAt(A, i);
    const bBit = bitAt(B, i);
    let diff = aBit - bBit - borrow;
    let nextBorrow: Bit = 0;
    if (diff < 0) {
      diff += 2;
      nextBorrow = 1;
    }
    columns.push({
      pos: i,
      a: aBit,
      b: bBit,
      borrowIn: borrow,
      diff: diff as Bit,
      borrowOut: nextBorrow,
      label:
        nextBorrow === 1
          ? `${aBit} − ${bBit} − ${borrow} = ${aBit - bBit - borrow} < 0 → borrow: use 2 + result`
          : `${aBit} − ${bBit} − ${borrow} = ${diff}`,
    });
    result |= BigInt(diff) << BigInt(i);
    borrow = nextBorrow;
  }

  const signedA = signedOf(A, width);
  const signedB = signedOf(B, width);
  const signedResult = signedOf(result, width);
  const overflow =
    (signedA < 0) !== (signedB < 0) && (signedResult < 0) !== (signedA < 0) && signedA !== 0n
      ? (signedA < 0) !== (signedResult < 0)
      : false;

  return {
    a: A,
    b: B,
    width,
    columns,
    result: mask(result, width),
    borrowOut: borrow,
    overflow,
    zero: mask(result, width) === 0n,
    sign: bitAt(result, width - 1) === 1,
    signedA,
    signedB,
    signedResult,
    viaTwosComplement: `${toBin(A, width)} + two's complement of ${toBin(B, width)} (${toBin(mask(~B + 1n, width), width)}) = ${toBin(mask(A + mask(~B + 1n, width), width), width)}`,
  };
}

/* ------------------------------------------------------------------ */
/* Multiplication — shift and add                                      */
/* ------------------------------------------------------------------ */

export type MulStep = { row: string; shifted: string; value: string };
export type MulResult = {
  a: bigint;
  b: bigint;
  width: number;
  rows: MulStep[];
  product: bigint;
  fullBinary: string;
  overflow: boolean;
  quotient: bigint;
};

export function mulSteps(a: number | bigint, b: number | bigint, width: number): MulResult {
  const A = mask(BigInt(a), width);
  const B = mask(BigInt(b), width);
  const rows: MulStep[] = [];
  let acc = 0n;
  for (let i = 0; i < width; i++) {
    if (bitAt(B, i) === 1) {
      const shifted = mask(A << BigInt(i), width * 2);
      acc += shifted;
      rows.push({
        row: toBin(A, width),
        shifted: " ".repeat(i) + toBin(A, width),
        value: `${A.toString(10)} × ${BigInt(2) ** BigInt(i)} = ${shifted.toString(10)}`,
      });
    } else {
      rows.push({ row: toBin(A, width), shifted: " ".repeat(i) + "0".repeat(width), value: `multiplicand bit ${i} = 0 → skip` });
    }
  }
  const product = mask(acc, width * 2);
  return {
    a: A,
    b: B,
    width,
    rows,
    product,
    fullBinary: product.toString(2).padStart(width * 2, "0"),
    overflow: product >> BigInt(width) !== 0n,
    quotient: A,
  };
}

/* ------------------------------------------------------------------ */
/* Division — restoring binary long division                           */
/* ------------------------------------------------------------------ */

export type DivStep = {
  step: number;
  remainder: string;
  bringDown: string;
  trial: string;
  quotientBit: Bit;
  note: string;
};
export type DivResult = {
  dividend: bigint;
  divisor: bigint;
  width: number;
  steps: DivStep[];
  quotient: bigint;
  remainder: bigint;
  error?: string;
};

export function divSteps(dividend: number | bigint, divisor: number | bigint, width: number): DivResult {
  const D = mask(BigInt(dividend), width);
  const d = mask(BigInt(divisor), width);
  if (d === 0n) {
    return {
      dividend: D,
      divisor: d,
      width,
      steps: [],
      quotient: 0n,
      remainder: 0n,
      error: "Division by zero is undefined.",
    };
  }
  const steps: DivStep[] = [];
  let rem = 0n;
  let quot = 0n;
  const totalBits = width;
  for (let i = totalBits - 1; i >= 0; i--) {
    rem = (rem << 1n) | BigInt(bitAt(D, i));
    const trial = rem - d;
    const qBit: Bit = trial >= 0 ? 1 : 0;
    if (qBit === 1) rem = trial;
    quot = (quot << 1n) | BigInt(qBit);
    steps.push({
      step: totalBits - i,
      remainder: toBin(rem, width),
      bringDown: toBin(D >> BigInt(i), i + 1),
      trial: `${toBin(rem + (qBit === 1 ? d : 0n), width)} ${qBit === 1 ? "≥" : "<"} ${toBin(d, width)}`,
      quotientBit: qBit,
      note:
        qBit === 1
          ? `remainder ≥ divisor → quotient bit 1, subtract`
          : `remainder < divisor → quotient bit 0`,
    });
  }
  return { dividend: D, divisor: d, width, steps, quotient: mask(quot, width), remainder: rem };
}

/* ------------------------------------------------------------------ */
/* Signed encodings                                                    */
/* ------------------------------------------------------------------ */

export type SignedMode = "signmag" | "ones" | "twos";
export const SIGNED_LABEL: Record<SignedMode, string> = {
  signmag: "Sign-magnitude",
  ones: "Ones' complement",
  twos: "Twos' complement",
};

export type EncodeResult = { ok: true; bits: bigint; note: string } | { ok: false; error: string };

export function encodeSigned(value: bigint, width: number, mode: SignedMode): EncodeResult {
  const maxPos = (1n << BigInt(width - 1)) - 1n;
  const minTwos = -(1n << BigInt(width - 1));
  const belowMin = mode === "twos" ? value < minTwos : value < -maxPos;
  if (value > maxPos || belowMin) {
    return {
      ok: false,
      error:
        mode === "signmag"
          ? `Out of range: sign-magnitude with ${width} bits holds −${maxPos} … +${maxPos}.`
          : mode === "ones"
            ? `Out of range: ones' complement with ${width} bits holds −${maxPos} … +${maxPos}.`
            : `Out of range: twos' complement with ${width} bits holds −${maxPos - 1n} … +${maxPos}.`,
    };
  }
  if (value >= 0n) {
    return { ok: true, bits: mask(value, width), note: `Positive values are identical in all three encodings.` };
  }
  const mag = mask(-value, width);
  if (mode === "signmag") {
    return { ok: true, bits: mask(mag | (1n << BigInt(width - 1)), width), note: `Sign bit set, magnitude ${mag.toString(10)} kept as-is.` };
  }
  if (mode === "ones") {
    return { ok: true, bits: mask(~mag, width), note: `Invert every bit of the magnitude ${toBin(mag, width)}.` };
  }
  if (value === -(1n << BigInt(width - 1))) {
    return { ok: true, bits: mask(1n << BigInt(width - 1), width), note: `−${(1n << BigInt(width - 1)).toString(10)} is representable only in twos' complement (100…0).` };
  }
  return { ok: true, bits: mask(-value, width) === 0n ? 0n : mask((1n << BigInt(width)) + value, width), note: `Magnitude inverted, then add 1 → two's complement.` };
}

export function decodeSigned(bits: number | bigint, width: number, mode: SignedMode): bigint {
  const m = mask(bits, width);
  const signBit = bitAt(m, width - 1);
  if (mode === "signmag") {
    const mag = m & ((1n << BigInt(width - 1)) - 1n);
    return signBit ? -mag : mag;
  }
  if (mode === "ones") {
    if (!signBit) return m;
    return -(mask(~m, width));
  }
  return signedOf(m, width);
}

/* ------------------------------------------------------------------ */
/* Bitwise logic & shifts                                              */
/* ------------------------------------------------------------------ */

export type LogicOp = "and" | "or" | "xor" | "not";
export const LOGIC_SYMBOL: Record<LogicOp, string> = { and: "AND", or: "OR", xor: "XOR", not: "NOT" };

export function logic(op: LogicOp, a: number | bigint, b: number | bigint, width: number): bigint {
  const A = mask(BigInt(a), width);
  const B = mask(BigInt(b), width);
  switch (op) {
    case "and":
      return A & B;
    case "or":
      return A | B;
    case "xor":
      return A ^ B;
    case "not":
      return mask(~A, width);
  }
}

export type ShiftOp = "shl" | "shr" | "sar";
export const SHIFT_LABEL: Record<ShiftOp, string> = {
  shl: "Left shift (<<)",
  shr: "Logical right shift (>>)",
  sar: "Arithmetic right shift (>>)",
};

export type ShiftResult = {
  result: bigint;
  cf: Bit;
  of: boolean;
  zero: boolean;
  sign: boolean;
  note: string;
};

export function shift(op: ShiftOp, value: number | bigint, width: number, amount: number): ShiftResult {
  const V = mask(BigInt(value), width);
  const amt = Math.max(0, Math.trunc(amount));
  const signBit = bitAt(V, width - 1);

  if (op === "shl") {
    const outBit = amt > 0 && amt <= width ? bitAt(V, width - amt) : 0;
    const result = amt >= width ? 0n : mask(V << BigInt(amt), width);
    const newSign = bitAt(result, width - 1);
    return {
      result,
      cf: outBit,
      of: amt === 1 ? newSign !== signBit : false,
      zero: result === 0n,
      sign: newSign === 1,
      note: `Shift left by ${amt}: bits move toward the MSB, vacated LSBs become 0, last bit leaving the register becomes CF.`,
    };
  }
  if (op === "shr") {
    const outBit = amt > 0 && amt <= width ? bitAt(V, amt - 1) : 0;
    const result = amt >= width ? 0n : V >> BigInt(amt);
    return {
      result,
      cf: outBit,
      of: amt === 1 ? signBit === 1 : false,
      zero: result === 0n,
      sign: bitAt(result, width - 1) === 1,
      note: `Logical right shift by ${amt}: vacated MSBs are filled with 0, so the sign is never preserved.`,
    };
  }
  // arithmetic right shift: replicate the sign bit
  const s = signedOf(V, width);
  const outBit = amt > 0 && amt <= width ? bitAt(V, amt - 1) : 0;
  const result = mask(amt >= width ? (signBit ? (1n << BigInt(width)) - 1n : 0n) : s >> BigInt(amt), width);
  return {
    result,
    cf: outBit,
    of: false,
    zero: result === 0n,
    sign: bitAt(result, width - 1) === 1,
    note: `Arithmetic right shift by ${amt}: the sign bit is replicated into the vacated MSBs, preserving the signed value.`,
  };
}

/* ------------------------------------------------------------------ */
/* Convenience: render any integer in all four bases                    */
/* ------------------------------------------------------------------ */

export function allBases(v: bigint, width: number): { binary: string; decimal: string; octal: string; hex: string } {
  const abs = mask(v < 0n ? -v : v, Math.max(width, 4));
  return {
    binary: (v < 0n ? "-" : "") + toBin(v < 0n ? -v : v, width),
    decimal: v.toString(10),
    octal: (v < 0n ? "-" : "") + abs.toString(8),
    hex: (v < 0n ? "-" : "") + abs.toString(16).toUpperCase(),
  };
}

export function radixText(v: bigint, base: Base, width: number): string {
  void width;
  const abs = v < 0n ? -v : v;
  return (v < 0n ? "-" : "") + formatRadix({ negative: false, int: abs, frac: 0n, fracDigits: 0 }, base);
}
