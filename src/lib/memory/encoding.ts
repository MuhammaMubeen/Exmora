/**
 * BYTEFORGE — data representation engine (Module 06).
 * ASCII / Unicode / UTF-8 encoding, byte ordering and bit-level views.
 * All functions are pure; multibyte sequences follow Unicode exactly.
 */

export type CodePointInfo = {
  char: string;
  codePoint: number;
  notation: string; // U+00E9
  name: string; // best-effort description
  utf8: number[];
  utf8Binary: string[];
  bytes: number;
  isAscii: boolean;
};

export function toBinary(value: number, width: number): string {
  return (value >>> 0).toString(2).padStart(width, "0").slice(-width);
}

export function toHex(value: number, width = 2): string {
  return value.toString(16).toUpperCase().padStart(width, "0");
}

/** Encodes one code point into its UTF-8 byte sequence. */
export function encodeCodePoint(cp: number): number[] {
  if (cp <= 0x7f) return [cp];
  if (cp <= 0x7ff) return [0xc0 | (cp >> 6), 0x80 | (cp & 0x3f)];
  if (cp <= 0xffff) return [0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f)];
  if (cp <= 0x10ffff) return [0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f)];
  throw new Error(`Code point U+${toHex(cp, 4)} is outside the Unicode range.`);
}

/** Splits a string into per-code-point records with their UTF-8 bytes. */
export function inspectText(text: string): CodePointInfo[] {
  const out: CodePointInfo[] = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    const utf8 = encodeCodePoint(cp);
    out.push({
      char: ch,
      codePoint: cp,
      notation: `U+${toHex(cp, 4)}`,
      name: describeCodePoint(cp, ch),
      utf8,
      utf8Binary: utf8.map((b) => toBinary(b, 8)),
      bytes: utf8.length,
      isAscii: cp <= 0x7f,
    });
  }
  return out;
}

/** Best-effort human label for a code point (no external data files). */
export function describeCodePoint(cp: number, ch: string): string {
  if (cp === 0x20) return "SPACE";
  if (cp === 0x09) return "CHARACTER TABULATION";
  if (cp === 0x0a) return "LINE FEED";
  if (cp === 0x0d) return "CARRIAGE RETURN";
  if (cp >= 0x30 && cp <= 0x39) return `DIGIT ${(cp - 0x30) % 10}`;
  if (cp >= 0x41 && cp <= 0x5a) return `LATIN CAPITAL LETTER ${ch}`;
  if (cp >= 0x61 && cp <= 0x7a) return `LATIN SMALL LETTER ${ch.toUpperCase()}`;
  if (cp < 0x20 || cp === 0x7f) return "CONTROL CHARACTER";
  if (cp <= 0x7f) return "ASCII PUNCTUATION / SYMBOL";
  if (cp >= 0xc0 && cp <= 0x24f) return "LATIN-1 / LATIN EXTENDED LETTER";
  if (cp >= 0x370 && cp <= 0x3ff) return "GREEK LETTER";
  if (cp >= 0x400 && cp <= 0x4ff) return "CYRILLIC LETTER";
  if (cp >= 0x900 && cp <= 0x97f) return "DEVANAGARI CHARACTER";
  if (cp >= 0x4e00 && cp <= 0x9fff) return "CJK UNIFIED IDEOGRAPH";
  if (cp >= 0x1f300 && cp <= 0x1faff) return "EMOJI / PICTOGRAPH";
  return "UNICODE CHARACTER";
}

export type DecodedByte = {
  byte: number;
  role: "lead" | "continuation" | "ascii";
  bits: string;
  detail: string;
};

export type DecodeResult = {
  ok: boolean;
  text: string;
  sequence: DecodedByte[];
  errors: string[];
  codePoints: { notation: string; value: number }[];
};

/** Decodes a byte array as UTF-8, reporting malformed sequences precisely. */
export function decodeUtf8(bytes: number[]): DecodeResult {
  const sequence: DecodedByte[] = [];
  const errors: string[] = [];
  const codePoints: { notation: string; value: number }[] = [];
  let text = "";
  let i = 0;

  while (i < bytes.length) {
    const b = bytes[i] & 0xff;
    const bits = toBinary(b, 8);
    if (b <= 0x7f) {
      sequence.push({ byte: b, role: "ascii", bits, detail: `0xxxxxxx — 1-byte sequence, ASCII ${b >= 32 && b < 127 ? String.fromCharCode(b) : "(control)"}` });
      text += String.fromCharCode(b);
      codePoints.push({ notation: `U+${toHex(b, 4)}`, value: b });
      i += 1;
      continue;
    }
    let extra = 0;
    let min = 0;
    let cp = 0;
    if ((b & 0xe0) === 0xc0) {
      extra = 1;
      min = 0x80;
      cp = b & 0x1f;
    } else if ((b & 0xf0) === 0xe0) {
      extra = 2;
      min = 0x800;
      cp = b & 0x0f;
    } else if ((b & 0xf8) === 0xf0) {
      extra = 3;
      min = 0x10000;
      cp = b & 0x07;
    } else {
      sequence.push({ byte: b, role: "lead", bits, detail: "invalid lead byte — 10xxxxxx or 11111xxx cannot start a sequence" });
      errors.push(`Byte ${toHex(b)} at index ${i} is not a valid UTF-8 lead byte.`);
      i += 1;
      continue;
    }

    sequence.push({ byte: b, role: "lead", bits, detail: `lead byte: expects ${extra} continuation byte(s)` });
    let valid = true;
    for (let k = 1; k <= extra; k++) {
      const c = bytes[i + k];
      if (c === undefined) {
        errors.push(`Truncated sequence at index ${i}: expected ${extra} continuation bytes, found ${k - 1}.`);
        valid = false;
        break;
      }
      if ((c & 0xc0) !== 0x80) {
        errors.push(`Byte ${toHex(c)} at index ${i + k} is not a continuation byte (must match 10xxxxxx).`);
        sequence.push({ byte: c, role: "continuation", bits: toBinary(c, 8), detail: "malformed continuation byte" });
        valid = false;
        break;
      }
      cp = (cp << 6) | (c & 0x3f);
      sequence.push({ byte: c, role: "continuation", bits: toBinary(c, 8), detail: `continuation: 10${toBinary(c & 0x3f, 6)}` });
    }
    if (!valid) {
      i += 1;
      continue;
    }
    if (cp < min) {
      errors.push(`Overlong encoding at index ${i}: U+${toHex(cp, 4)} should use fewer bytes.`);
      i += extra + 1;
      continue;
    }
    if (cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) {
      errors.push(`U+${toHex(cp, 4)} is not a valid Unicode scalar value.`);
      i += extra + 1;
      continue;
    }
    text += String.fromCodePoint(cp);
    codePoints.push({ notation: `U+${toHex(cp, 4)}`, value: cp });
    i += extra + 1;
  }

  return { ok: errors.length === 0, text, sequence, errors, codePoints };
}

/** Encodes text to a byte array (UTF-8). */
export function encodeUtf8(text: string): number[] {
  const out: number[] = [];
  for (const ch of text) out.push(...encodeCodePoint(ch.codePointAt(0) ?? 0));
  return out;
}

/* ---------------- byte ordering ---------------- */

export type EndianView = {
  value: number;
  widthBits: 8 | 16 | 32;
  little: number[];
  big: number[];
  littleHex: string;
  bigHex: string;
};

export function endianView(value: number, widthBits: 8 | 16 | 32): EndianView {
  const byteCount = widthBits / 8;
  const little: number[] = [];
  const big: number[] = [];
  for (let i = 0; i < byteCount; i++) {
    little.push((value >> (i * 8)) & 0xff);
    big.push((value >> ((byteCount - 1 - i) * 8)) & 0xff);
  }
  return {
    value,
    widthBits,
    little,
    big,
    littleHex: little.map((b) => toHex(b)).join(" "),
    bigHex: big.map((b) => toHex(b)).join(" "),
  };
}

/* ---------------- memory grid helpers ---------------- */

export type MemoryCell = { offset: number; byte: number; bits: string; ascii: string };

export function buildMemoryGrid(bytes: number[], startOffset = 0, columns = 16, rows = 4): MemoryCell[][] {
  const grid: MemoryCell[][] = [];
  for (let r = 0; r < rows; r++) {
    const row: MemoryCell[] = [];
    for (let c = 0; c < columns; c++) {
      const idx = r * columns + c;
      const byte = idx < bytes.length ? bytes[idx] & 0xff : 0;
      row.push({
        offset: startOffset + idx,
        byte,
        bits: toBinary(byte, 8),
        ascii: byte >= 32 && byte < 127 ? String.fromCharCode(byte) : "·",
      });
    }
    grid.push(row);
  }
  return grid;
}

/* ---------------- printable ASCII reference ---------------- */

export type AsciiRow = { code: number; char: string; binary: string; hex: string; name: string };

export function asciiTable(from = 32, to = 127): AsciiRow[] {
  const rows: AsciiRow[] = [];
  for (let c = from; c < to; c++) {
    rows.push({
      code: c,
      char: c === 32 ? "␣" : String.fromCharCode(c),
      binary: toBinary(c, 8),
      hex: toHex(c),
      name: describeCodePoint(c, String.fromCharCode(c)),
    });
  }
  return rows;
}
