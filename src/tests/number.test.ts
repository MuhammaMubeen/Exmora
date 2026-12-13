import { describe, expect, it } from "vitest";
import {
  conversionSteps,
  convertRadix,
  formatRadix,
  parseRadix,
  placeValues,
  toDecimalText,
  validateDigits,
} from "@/lib/number/convert";
import {
  addBits,
  decodeSigned,
  divSteps,
  encodeSigned,
  logic,
  mask,
  mulSteps,
  shift,
  signedOf,
  subBits,
  toBin,
} from "@/lib/number/arithmetic";

const norm = (r: ReturnType<typeof convertRadix>): string => (r.ok ? r.normalized : `ERR:${r.error}`);

describe("digit validation", () => {
  it("accepts legal digits", () => {
    expect(validateDigits("1011", 2).ok).toBe(true);
    expect(validateDigits("777", 8).ok).toBe(true);
    expect(validateDigits("1F", 16).ok).toBe(true);
  });
  it("rejects illegal digits with a position", () => {
    const r = validateDigits("102", 2);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/position 3/);
    expect(validateDigits("1G", 16).ok).toBe(false);
    expect(validateDigits("89", 8).ok).toBe(false);
  });
});

describe("base conversion (reference cases)", () => {
  it("converts decimal ↔ binary", () => {
    expect(norm(convertRadix("255", 10, 2))).toBe("11111111");
    expect(norm(convertRadix("11111111", 2, 10))).toBe("255");
    expect(norm(convertRadix("0", 10, 2))).toBe("0");
  });

  it("converts octal and hex both ways", () => {
    expect(norm(convertRadix("1F", 16, 10))).toBe("31");
    expect(norm(convertRadix("377", 8, 2))).toBe("11111111");
    expect(norm(convertRadix("48879", 10, 16))).toBe("BEEF");
    expect(norm(convertRadix("D6", 16, 8))).toBe("326");
  });

  it("routes binary → hex through grouping", () => {
    expect(norm(convertRadix("11010110", 2, 16))).toBe("D6");
    expect(norm(convertRadix("11010110", 2, 8))).toBe("326");
  });

  it("handles negative values", () => {
    expect(norm(convertRadix("-255", 10, 2))).toBe("-11111111");
  });

  it("converts fractional values", () => {
    expect(norm(convertRadix("0.625", 10, 2))).toBe("0.101");
    expect(norm(convertRadix("0.101", 2, 10))).toBe("0.625");
  });

  it("rejects malformed input", () => {
    expect(convertRadix("", 10, 2).ok).toBe(false);
    expect(convertRadix("1.2.3", 10, 2).ok).toBe(false);
    expect(convertRadix("2", 2, 10).ok).toBe(false);
  });

  it("keeps round-trip fidelity for a sweep of values", () => {
    for (let i = -500; i <= 500; i += 7) {
      const r = convertRadix(String(i), 10, 2);
      expect(r.ok).toBe(true);
      if (r.ok) expect(norm(convertRadix(r.normalized, 2, 10))).toBe(String(i));
    }
  });
});

describe("conversion steps", () => {
  it("produces ordered steps and an output", () => {
    const s = conversionSteps("101", 2, 10);
    expect(s.output).toBe("5");
    expect(s.steps.length).toBeGreaterThan(0);
    expect(s.steps.map((x) => x.n)).toEqual(s.steps.map((_, i) => i + 1));
  });

  it("1000₂ = 8₁₀ = 10₈ = 8₁₆", () => {
    expect(norm(convertRadix("1000", 2, 10))).toBe("8");
    expect(norm(convertRadix("1000", 2, 8))).toBe("10");
    expect(norm(convertRadix("1000", 2, 16))).toBe("8");
  });

  it("place values list powers of the base", () => {
    const pv = placeValues("101", 2);
    expect(pv.map((p) => p.power)).toEqual([2, 1, 0]);
    expect(pv.map((p) => p.contribution)).toEqual(["4", "0", "1"]);
  });
});

describe("addition with carry propagation", () => {
  it("adds 101 + 011 = 1000 with carries", () => {
    const r = addBits(0b101, 0b011, 4);
    expect(r.result).toBe(0b1000n);
    expect(r.carryOut).toBe(0);
    expect(r.columns[0]).toMatchObject({ a: 1, b: 1, carryIn: 0, sum: 0, carryOut: 1 });
    expect(r.columns[1]).toMatchObject({ sum: 0, carryOut: 1 });
    expect(r.columns[2]).toMatchObject({ sum: 0, carryOut: 1 });
    expect(r.columns[3]).toMatchObject({ sum: 1, carryIn: 1 });
  });

  it("distinguishes carry-out from signed overflow", () => {
    // −1 + 1 = 0 in four-bit twos' complement: carry out, but no signed overflow
    const carryOnly = addBits(0b1111, 0b0001, 4);
    expect(carryOnly.carryOut).toBe(1);
    expect(carryOnly.overflow).toBe(false);
    expect(carryOnly.signedResult).toBe(0n);

    const overflow = addBits(0b0111, 0b0111, 4);
    expect(overflow.carryOut).toBe(0);
    expect(overflow.overflow).toBe(true);
    expect(overflow.signedResult).toBe(-2n);
  });

  it("sets zero and sign flags", () => {
    const r = addBits(0b1000, 0b1000, 4);
    expect(r.result).toBe(0n);
    expect(r.zero).toBe(true);
    expect(r.sign).toBe(false);
    expect(r.overflow).toBe(true);
  });

  it("adds with carry-in", () => {
    const r = addBits(0b1111, 0, 4, 1);
    expect(r.result).toBe(0n);
    expect(r.carryOut).toBe(1);
  });
});

describe("subtraction with borrows", () => {
  it("computes 1000 − 0011 = 0101", () => {
    const r = subBits(0b1000, 0b0011, 4);
    expect(r.result).toBe(0b0101n);
    expect(r.borrowOut).toBe(0);
  });

  it("produces borrow chains", () => {
    const r = subBits(0b1000, 0b0111, 4);
    expect(r.result).toBe(1n);
    expect(r.columns[0].borrowOut).toBe(1);
  });

  it("wraps below zero in fixed width", () => {
    const r = subBits(0b0011, 0b0101, 4);
    expect(r.result).toBe(0b1110n);
    expect(r.signedResult).toBe(-2n);
  });
});

describe("multiplication and division", () => {
  it("multiplies 7 × 3 = 21", () => {
    const r = mulSteps(7, 3, 8);
    expect(r.product).toBe(21n);
    expect(r.rows.length).toBe(8);
    expect(r.overflow).toBe(false);
  });

  it("flags overflow when the product exceeds the width", () => {
    const r = mulSteps(0b1111, 0b1111, 4);
    expect(r.product).toBe(225n);
    expect(r.overflow).toBe(true);
  });

  it("divides with remainder", () => {
    const r = divSteps(17, 5, 8);
    expect(r.quotient).toBe(3n);
    expect(r.remainder).toBe(2n);
    expect(r.steps.length).toBe(8);
  });

  it("rejects division by zero", () => {
    expect(divSteps(10, 0, 8).error).toMatch(/zero/i);
  });
});

describe("signed encodings", () => {
  it("encodes and decodes −5 in three modes at 8 bits", () => {
    const sm = encodeSigned(-5n, 8, "signmag");
    const oc = encodeSigned(-5n, 8, "ones");
    const tc = encodeSigned(-5n, 8, "twos");
    expect(sm.ok && toBin(sm.bits, 8)).toBe("10000101");
    expect(oc.ok && toBin(oc.bits, 8)).toBe("11111010");
    expect(tc.ok && toBin(tc.bits, 8)).toBe("11111011");
    expect(decodeSigned(0b11111011, 8, "twos")).toBe(-5n);
    expect(decodeSigned(0b11111010, 8, "ones")).toBe(-5n);
    expect(decodeSigned(0b10000101, 8, "signmag")).toBe(-5n);
  });

  it("rejects values outside the width", () => {
    expect(encodeSigned(128n, 8, "twos").ok).toBe(false);
    expect(encodeSigned(-129n, 8, "twos").ok).toBe(false);
    expect(encodeSigned(-128n, 8, "twos").ok).toBe(true);
    expect(encodeSigned(-128n, 8, "signmag").ok).toBe(false);
  });

  it("signedOf reads two's complement values", () => {
    expect(signedOf(0b11111111, 8)).toBe(-1n);
    expect(signedOf(0b01111111, 8)).toBe(127n);
  });
});

describe("bitwise logic and shifts", () => {
  it("computes AND / OR / XOR / NOT", () => {
    expect(logic("and", 0b1100, 0b1010, 4)).toBe(0b1000n);
    expect(logic("or", 0b1100, 0b1010, 4)).toBe(0b1110n);
    expect(logic("xor", 0b1100, 0b1010, 4)).toBe(0b0110n);
    expect(logic("not", 0b1100, 0, 4)).toBe(0b0011n);
  });

  it("masks results to the configured width", () => {
    expect(logic("or", 0b1111, 0b0001, 4)).toBe(0b1111n);
    expect(mask(0b10011, 4)).toBe(0b0011n);
  });

  it("left shift moves bits and sets CF from the last bit out", () => {
    const r = shift("shl", 0b1001, 4, 1);
    expect(r.result).toBe(0b0010n);
    expect(r.cf).toBe(1);
    expect(r.of).toBe(true);
  });

  it("logical right shift fills with zero", () => {
    const r = shift("shr", 0b1001, 4, 1);
    expect(r.result).toBe(0b0100n);
    expect(r.cf).toBe(1);
  });

  it("arithmetic right shift replicates the sign", () => {
    expect(shift("sar", 0b1001, 4, 1).result).toBe(0b1100n);
    expect(shift("sar", 0b0110, 4, 1).result).toBe(0b0011n);
  });
});

describe("helpers", () => {
  it("formats and parses back", () => {
    const p = parseRadix("-1011.01", 2);
    expect(p.ok).toBe(true);
    if (p.ok) {
      expect(formatRadix(p.value, 2)).toBe("-1011.01");
      expect(toDecimalText(p.value, 2)).toBe("-11.25");
    }
  });
});
