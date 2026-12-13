import { describe, expect, it } from "vitest";
import {
  asciiTable,
  buildMemoryGrid,
  decodeUtf8,
  encodeCodePoint,
  encodeUtf8,
  endianView,
  inspectText,
  toBinary,
  toHex,
} from "@/lib/memory/encoding";

describe("bit and hex helpers", () => {
  it("formats fixed-width binary", () => {
    expect(toBinary(5, 8)).toBe("00000101");
    expect(toBinary(255, 4)).toBe("1111");
    expect(toHex(10, 2)).toBe("0A");
  });
});

describe("ASCII and UTF-8 encoding", () => {
  it("encodes ASCII as single bytes", () => {
    expect(encodeUtf8("A")).toEqual([0x41]);
    expect(encodeUtf8("Hello")).toEqual([0x48, 0x65, 0x6c, 0x6c, 0x6f]);
  });

  it("encodes 2-, 3- and 4-byte sequences", () => {
    expect(encodeCodePoint(0x00e9)).toEqual([0xc3, 0xa9]); // é
    expect(encodeCodePoint(0x20ac)).toEqual([0xe2, 0x82, 0xac]); // €
    expect(encodeCodePoint(0x1f600)).toEqual([0xf0, 0x9f, 0x98, 0x80]); // 😀
  });

  it("inspects text per code point with byte counts", () => {
    const info = inspectText("aé");
    expect(info).toHaveLength(2);
    expect(info[0]).toMatchObject({ notation: "U+0061", bytes: 1, isAscii: true });
    expect(info[1]).toMatchObject({ notation: "U+00E9", bytes: 2, isAscii: false });
    expect(info[1].utf8).toEqual([0xc3, 0xa9]);
    expect(info[1].utf8Binary).toEqual(["11000011", "10101001"]);
  });

  it("distinguishes characters, code points and bytes", () => {
    const info = inspectText("😀");
    expect(info[0].char).toHaveLength(2); // one UTF-16 code unit pair
    expect(info[0].codePoint).toBe(0x1f600);
    expect(info[0].bytes).toBe(4);
  });

  it("decodes UTF-8 back to the original text", () => {
    const samples = ["Hello, world!", "café", "€100", "日本語", "🙂🚀", "mixed ASCII → 日本"];
    for (const s of samples) {
      const res = decodeUtf8(encodeUtf8(s));
      expect(res.ok, s).toBe(true);
      expect(res.errors, s).toEqual([]);
      expect(res.text, s).toBe(s);
    }
  });

  it("reports malformed UTF-8 instead of guessing", () => {
    expect(decodeUtf8([0x80]).ok).toBe(false); // stray continuation
    expect(decodeUtf8([0xc3]).errors[0]).toMatch(/truncated/i);
    expect(decodeUtf8([0xe2, 0x28, 0xa1]).errors[0]).toMatch(/continuation/i);
    expect(decodeUtf8([0xc0, 0xaf]).errors[0]).toMatch(/overlong/i);
  });

  it("builds the printable ASCII table", () => {
    const rows = asciiTable();
    expect(rows).toHaveLength(95);
    expect(rows[0]).toMatchObject({ code: 32, hex: "20" });
    expect(rows[rows.length - 1].code).toBe(126);
  });
});

describe("byte ordering", () => {
  it("splits a 32-bit value into little- and big-endian bytes", () => {
    const v = endianView(0x12345678, 32);
    expect(v.little).toEqual([0x78, 0x56, 0x34, 0x12]);
    expect(v.big).toEqual([0x12, 0x34, 0x56, 0x78]);
    expect(v.littleHex).toBe("78 56 34 12");
  });

  it("handles 16-bit words the way the 8086 stores them", () => {
    const w = endianView(0xabcd, 16);
    expect(w.little).toEqual([0xcd, 0xab]);
    expect(w.big).toEqual([0xab, 0xcd]);
  });

  it("8-bit values are identical in both orders", () => {
    const b = endianView(0x5a, 8);
    expect(b.little).toEqual(b.big);
  });
});

describe("memory grid", () => {
  it("lays out bytes with offsets, bits and ASCII", () => {
    const grid = buildMemoryGrid(encodeUtf8("Hi"), 0, 16, 1);
    expect(grid[0][0]).toMatchObject({ offset: 0, byte: 0x48, ascii: "H" });
    expect(grid[0][1]).toMatchObject({ byte: 0x69, ascii: "i" });
    expect(grid[0][2].bits).toBe("00000000");
    expect(grid[0][2].ascii).toBe("·");
  });
});
