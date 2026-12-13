import { describe, expect, it } from "vitest";
import { ALU_OPS, fullAdder, fullAdderTable, fullSubtractor, halfAdder, halfSubtractor, runAlu, type AluOp } from "@/lib/alu/circuits";

describe("half adder", () => {
  it("produces sum and carry for all four combinations", () => {
    expect(halfAdder(0, 0)).toMatchObject({ sum: 0, carry: 0 });
    expect(halfAdder(0, 1)).toMatchObject({ sum: 1, carry: 0 });
    expect(halfAdder(1, 0)).toMatchObject({ sum: 1, carry: 0 });
    expect(halfAdder(1, 1)).toMatchObject({ sum: 0, carry: 1 });
  });
});

describe("full adder", () => {
  it("matches all eight reference rows", () => {
    const rows = fullAdderTable();
    expect(rows).toHaveLength(8);
    for (const r of rows) {
      const total = r.a + r.b + r.cin;
      expect(r.sum, `sum ${r.a}${r.b}${r.cin}`).toBe((total % 2) as 0 | 1);
      expect(r.carry, `carry ${r.a}${r.b}${r.cin}`).toBe((total >= 2 ? 1 : 0) as 0 | 1);
    }
  });

  it("is built from two half adders and an OR", () => {
    const fa = fullAdder(1, 1, 1);
    expect(fa.sum).toBe(1);
    expect(fa.carry).toBe(1);
    expect(fa.ha1).toMatchObject({ sum: 0, carry: 1 });
    expect(fa.ha2).toMatchObject({ sum: 1, carry: 0 });
    expect(fa.or).toBe(1);
  });
});

describe("subtractors", () => {
  it("half subtractor truth table", () => {
    expect(halfSubtractor(0, 0)).toMatchObject({ diff: 0, borrow: 0 });
    expect(halfSubtractor(0, 1)).toMatchObject({ diff: 1, borrow: 1 });
    expect(halfSubtractor(1, 0)).toMatchObject({ diff: 1, borrow: 0 });
    expect(halfSubtractor(1, 1)).toMatchObject({ diff: 0, borrow: 0 });
  });

  it("full subtractor handles borrow-in", () => {
    // 0 − 0 − 1 → diff 1, borrow 1
    expect(fullSubtractor(0, 0, 1)).toMatchObject({ diff: 1, borrow: 1 });
    // 1 − 1 − 1 → diff 1, borrow 1
    expect(fullSubtractor(1, 1, 1)).toMatchObject({ diff: 1, borrow: 1 });
    // 1 − 0 − 0 → diff 1, borrow 0
    expect(fullSubtractor(1, 0, 0)).toMatchObject({ diff: 1, borrow: 0 });
  });
});

describe("4-bit ALU", () => {
  it("adds with correct flags", () => {
    const r = runAlu(0b0111, 0b0001, "ADD", 4);
    expect(r.result).toBe(0b1000n);
    expect(r.flags.C).toBe(0);
    expect(r.flags.V).toBe(1); // positive + positive = negative
    expect(r.flags.S).toBe(1);
    expect(r.flags.Z).toBe(0);
  });

  it("detects carry-out without signed overflow", () => {
    const r = runAlu(0b1111, 0b0001, "ADD", 4);
    expect(r.result).toBe(0n);
    expect(r.flags.C).toBe(1);
    expect(r.flags.V).toBe(0);
    expect(r.flags.Z).toBe(1);
  });

  it("subtracts and reports no-borrow as CF=1", () => {
    const r = runAlu(9, 4, "SUB", 8);
    expect(r.result).toBe(5n);
    expect(r.flags.C).toBe(1);
    expect(r.flags.Z).toBe(0);
    const borrow = runAlu(4, 9, "SUB", 8);
    expect(borrow.result).toBe(0b11111011n); // −5
    expect(borrow.flags.C).toBe(0); // borrow occurred
    expect(borrow.signed.result).toBe(-5n);
  });

  it("performs logic operations with cleared arithmetic flags", () => {
    for (const op of ["AND", "OR", "XOR", "NOT"] as AluOp[]) {
      const r = runAlu(0b1100, 0b1010, op, 4);
      expect(r.flags.C, op).toBe(0);
      expect(r.flags.V, op).toBe(0);
      expect(r.flags.Z, op).toBe(r.result === 0n ? 1 : 0);
    }
    expect(runAlu(0b1100, 0b1010, "AND", 4).result).toBe(0b1000n);
    expect(runAlu(0b1100, 0b1010, "OR", 4).result).toBe(0b1110n);
    expect(runAlu(0b1100, 0b1010, "XOR", 4).result).toBe(0b0110n);
    expect(runAlu(0b1100, 0, "NOT", 4).result).toBe(0b0011n);
  });

  it("shifts and moves the boundary bit into CF", () => {
    const shl = runAlu(0b1001, 0, "SHL", 4);
    expect(shl.result).toBe(0b0010n);
    expect(shl.flags.C).toBe(1);
    const shr = runAlu(0b1001, 0, "SHR", 4);
    expect(shr.result).toBe(0b0100n);
    expect(shr.flags.C).toBe(1);
  });

  it("exposes an opcode for every operation", () => {
    const codes = ALU_OPS.map((o) => o.code);
    expect(new Set(codes).size).toBe(ALU_OPS.length);
    for (const o of ALU_OPS) expect(runAlu(3, 2, o.id, 8).fn).toBeTruthy();
  });

  it("is deterministic for signed results", () => {
    const r = runAlu(-5, 3, "ADD", 8);
    expect(r.result).toBe(0b11111110n); // −2
    expect(r.signed.result).toBe(-2n);
  });
});
