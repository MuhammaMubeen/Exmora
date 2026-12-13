/**
 * BYTEFORGE — arithmetic circuits & ALU (Module 03).
 * Every function is built from gate-level primitives so the interface can
 * show exactly which XOR / AND / OR terms produced a sum, difference or flag.
 */

export type Bit = 0 | 1;

export type HalfAdderOut = { sum: Bit; carry: Bit; xor: Bit; and: Bit };
export type FullAdderOut = {
  sum: Bit;
  carry: Bit;
  ha1: { sum: Bit; carry: Bit };
  ha2: { sum: Bit; carry: Bit };
  or: Bit;
};

/** Half adder: sum = A⊕B, carry = A·B */
export function halfAdder(a: Bit, b: Bit): HalfAdderOut {
  const xor = (a ^ b) as Bit;
  const and = (a & b) as Bit;
  return { sum: xor, carry: and, xor, and };
}

/** Full adder built from two half adders and one OR gate. */
export function fullAdder(a: Bit, b: Bit, cin: Bit): FullAdderOut {
  const ha1 = halfAdder(a, b);
  const ha2 = halfAdder(ha1.sum, cin);
  const or = (ha1.carry | ha2.carry) as Bit;
  return { sum: ha2.sum, carry: or, ha1, ha2, or };
}

export type HalfSubtractorOut = { diff: Bit; borrow: Bit; xor: Bit; andNot: Bit };
export function halfSubtractor(a: Bit, b: Bit): HalfSubtractorOut {
  const xor = (a ^ b) as Bit;
  const andNot = ((~a & b) & 1) as Bit;
  return { diff: xor, borrow: andNot, xor, andNot };
}

export type FullSubtractorOut = { diff: Bit; borrow: Bit; hs1: HalfSubtractorOut; hs2: HalfSubtractorOut; or: Bit };
export function fullSubtractor(a: Bit, b: Bit, bin: Bit): FullSubtractorOut {
  const hs1 = halfSubtractor(a, b);
  const hs2 = halfSubtractor(hs1.diff, bin);
  const or = (hs1.borrow | hs2.borrow) as Bit;
  return { diff: hs2.diff, borrow: or, hs1, hs2, or };
}

/** Truth table rows for a 1-bit full adder (all 8 combinations). */
export function fullAdderTable(): { a: Bit; b: Bit; cin: Bit; sum: Bit; carry: Bit }[] {
  const rows: { a: Bit; b: Bit; cin: Bit; sum: Bit; carry: Bit }[] = [];
  for (let i = 0; i < 8; i++) {
    const a = ((i >> 2) & 1) as Bit;
    const b = ((i >> 1) & 1) as Bit;
    const cin = (i & 1) as Bit;
    const fa = fullAdder(a, b, cin);
    rows.push({ a, b, cin, sum: fa.sum, carry: fa.carry });
  }
  return rows;
}

/* ------------------------------------------------------------------ */
/* ALU                                                                 */
/* ------------------------------------------------------------------ */

export type AluOp = "ADD" | "SUB" | "AND" | "OR" | "XOR" | "NOT" | "SHL" | "SHR";

export const ALU_OPS: { id: AluOp; code: string; name: string; fn: string }[] = [
  { id: "ADD", code: "000", name: "Add", fn: "F = A + B" },
  { id: "SUB", code: "001", name: "Subtract", fn: "F = A − B" },
  { id: "AND", code: "010", name: "AND", fn: "F = A · B" },
  { id: "OR", code: "011", name: "OR", fn: "F = A + B" },
  { id: "XOR", code: "100", name: "XOR", fn: "F = A ⊕ B" },
  { id: "NOT", code: "101", name: "NOT A", fn: "F = A'" },
  { id: "SHL", code: "110", name: "Shift left", fn: "F = A << 1" },
  { id: "SHR", code: "111", name: "Shift right", fn: "F = A >> 1" },
];

export type AluFlags = { C: Bit; Z: Bit; S: Bit; V: Bit };

export type AluResult = {
  a: bigint;
  b: bigint;
  op: AluOp;
  width: number;
  result: bigint;
  flags: AluFlags;
  fn: string;
  detail: string;
  signed: { a: bigint; b: bigint; result: bigint };
};

function mask(v: bigint, width: number): bigint {
  return v & ((1n << BigInt(width)) - 1n);
}

function signedOf(v: bigint, width: number): bigint {
  const m = mask(v, width);
  return m >= 1n << BigInt(width - 1) ? m - (1n << BigInt(width)) : m;
}

/** Generic N-bit ALU. `cin` is used only by ADD (and 1 for SUB's carry-in). */
export function runAlu(a: number | bigint, b: number | bigint, op: AluOp, width: number, cin: 0 | 1 = 0): AluResult {
  const A = mask(BigInt(a), width);
  const B = mask(BigInt(b), width);
  let result = 0n;
  let C: Bit = 0;
  let V: Bit = 0;
  let detail = "";

  const bitOf = (v: bigint, i: number): Bit => Number((v >> BigInt(i)) & 1n) as Bit;

  if (op === "ADD") {
    let carry: Bit = cin;
    let carryIntoMsb: Bit = cin;
    const terms: string[] = [];
    for (let i = 0; i < width; i++) {
      const fa = fullAdder(bitOf(A, i), bitOf(B, i), carry);
      result |= BigInt(fa.sum) << BigInt(i);
      terms.push(`bit${i}: sum ${fa.sum}, carry ${fa.carry}`);
      carry = fa.carry;
      if (i === width - 2) carryIntoMsb = carry;
    }
    C = carry;
    V = (carryIntoMsb ^ C) as Bit;
    detail = `Ripple-carry addition with ${width} full adders${cin ? " and carry-in 1" : ""} — ${terms.join("; ")}.`;
  } else if (op === "SUB") {
    // A − B = A + two's-complement(B), carry-in forced to 1
    const notB = mask(~B, width);
    let carry: Bit = 1;
    let carryIntoMsb: Bit = 1;
    for (let i = 0; i < width; i++) {
      const fa = fullAdder(bitOf(A, i), bitOf(notB, i), carry);
      result |= BigInt(fa.sum) << BigInt(i);
      carry = fa.carry;
      if (i === width - 2) carryIntoMsb = carry;
    }
    C = carry; // 1 = no borrow (x86 convention: CF set means no borrow)
    V = (carryIntoMsb ^ C) as Bit;
    detail = `A + NOT(B) + 1 (two's complement subtraction) over ${width} full adders.`;
  } else if (op === "AND") {
    result = A & B;
    detail = "Bitwise AND — each bit is the AND of the corresponding operand bits.";
  } else if (op === "OR") {
    result = A | B;
    detail = "Bitwise OR — each bit is the OR of the corresponding operand bits.";
  } else if (op === "XOR") {
    result = A ^ B;
    detail = "Bitwise XOR — each bit is the XOR of the corresponding operand bits.";
  } else if (op === "NOT") {
    result = mask(~A, width);
    detail = "Bitwise NOT of A — every bit inverted within the width.";
  } else if (op === "SHL") {
    result = mask(A << 1n, width);
    C = bitOf(A, width - 1);
    V = (bitOf(result, width - 1) ^ bitOf(A, width - 1)) as Bit;
    detail = "Shift left by one: MSB moves into the carry flag, a 0 enters the LSB.";
  } else {
    result = A >> 1n;
    C = Number(A & 1n) as Bit;
    detail = "Logical shift right by one: LSB moves into the carry flag, a 0 enters the MSB.";
  }

  const Z: Bit = result === 0n ? 1 : 0;
  const S: Bit = Number((result >> BigInt(width - 1)) & 1n) as Bit;

  return {
    a: A,
    b: B,
    op,
    width,
    result: mask(result, width),
    flags: { C, Z, S, V },
    fn: ALU_OPS.find((o) => o.id === op)?.fn ?? "",
    detail,
    signed: { a: signedOf(A, width), b: signedOf(B, width), result: signedOf(mask(result, width), width) },
  };
}

export function flagsToText(f: AluFlags): string {
  return `CF=${f.C} ZF=${f.Z} SF=${f.S} OF=${f.V}`;
}
