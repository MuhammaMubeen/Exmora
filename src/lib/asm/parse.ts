/**
 * BYTEFORGE — 8086 assembly front end: line lexing, operand parsing and
 * literal parsing. Everything here is pure and testable; the assembler in
 * `assembler.ts` runs it twice (address collection, then label resolution).
 */

import type { Operand, RegSize } from "./types";

export const WORD_REGS = ["AX", "BX", "CX", "DX", "SP", "BP", "SI", "DI"];
export const BYTE_REGS = ["AH", "AL", "BH", "BL", "CH", "CL", "DH", "DL"];
export const SEG_REGS = ["CS", "DS", "SS", "ES"];

export function isWordReg(n: string): boolean {
  return WORD_REGS.includes(n);
}
export function isByteReg(n: string): boolean {
  return BYTE_REGS.includes(n);
}
export function isSegReg(n: string): boolean {
  return SEG_REGS.includes(n);
}
export function isRegister(n: string): boolean {
  return isWordReg(n) || isByteReg(n) || isSegReg(n);
}

/** All mnemonics the assembler accepts (kept in sync with INSTRUCTION_TABLE). */
export const MNEMONIC_NAMES = new Set(
  (
    "mov xchg lea push pop add adc sub sbb inc dec mul imul div idiv neg cmp " +
    "and or xor not test shl shr sal sar rol ror rcl rcr jmp je jz jne jnz jc jnc " +
    "ja jae jb jbe jg jge jl jle call ret loop loope loopne nop hlt int cli sti cld std stc clc cmc"
  ).split(" ")
);

export const DIRECTIVE_NAMES = new Set(["db", "dw", "dd"]);

/** Removes `;` comments while respecting quoted strings. */
export function stripComment(line: string): string {
  let inQuote: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuote) {
      if (ch === inQuote) inQuote = null;
      continue;
    }
    if (ch === "'" || ch === '"') {
      inQuote = ch;
      continue;
    }
    if (ch === ";") return line.slice(0, i);
  }
  return line;
}

/** Splits a line into `label? mnemonic? operands?`. */
export function splitLine(raw: string): { label: string | null; mnemonic: string | null; rest: string } {
  let line = stripComment(raw);
  let label: string | null = null;

  const labelMatch = /^\s*([A-Za-z_@?][\w@?]*)\s*:\s*/.exec(line);
  if (labelMatch) {
    label = labelMatch[1];
    line = line.slice(labelMatch[0].length);
  } else {
    // MASM style label without a colon: `VALS DW 1, 2`
    const bare = /^\s*([A-Za-z_@?][\w@?]*)\s+([A-Za-z]+)\b/.exec(line);
    if (bare && !MNEMONIC_NAMES.has(bare[1].toLowerCase())) {
      const second = bare[2].toLowerCase();
      if (MNEMONIC_NAMES.has(second) || DIRECTIVE_NAMES.has(second)) {
        label = bare[1];
        line = line.slice(bare[0].length - bare[2].length);
      }
    }
  }
  line = line.trim();
  if (!line) return { label, mnemonic: null, rest: "" };

  const mnMatch = /^([A-Za-z]+)(?:\.(byte|word|dword|BYTE|WORD|DWORD))?\b/.exec(line);
  if (!mnMatch) return { label, mnemonic: null, rest: line };
  const mnemonic = (mnMatch[1] + (mnMatch[2] ? "." + mnMatch[2].toLowerCase() : "")).toLowerCase();
  const rest = line.slice(mnMatch[0].length).trim();
  return { label, mnemonic, rest };
}

/** Splits on commas that are not inside brackets or quotes. */
export function splitOperands(text: string): string[] {
  if (!text.trim()) return [];
  const parts: string[] = [];
  let depth = 0;
  let inQuote: string | null = null;
  let cur = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuote) {
      cur += ch;
      if (ch === inQuote) inQuote = null;
      continue;
    }
    if (ch === "'" || ch === '"') {
      inQuote = ch;
      cur += ch;
      continue;
    }
    if (ch === "[" || ch === "(") depth++;
    if (ch === "]" || ch === ")") depth--;
    if (ch === "," && depth === 0) {
      parts.push(cur.trim());
      cur = "";
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

/**
 * Parses an integer literal: 123, -12, 0x1F, 1Fh, 1010b, 0b1010, 777o, 'A'.
 * Returns null when the text is not a literal (it may be a label).
 */
export function parseNumber(text: string): number | null {
  const t = text.trim();
  if (!t) return null;

  const char = /^(['"])(.)\1$/.exec(t);
  if (char) return char[2].charCodeAt(0);

  let sign = 1;
  let body = t;
  if (body[0] === "-" || body[0] === "+") {
    sign = body[0] === "-" ? -1 : 1;
    body = body.slice(1).trim();
  }

  if (/^0x[0-9a-f]+$/i.test(body)) return sign * parseInt(body.slice(2), 16);
  if (/^0b[01]+$/i.test(body)) return sign * parseInt(body.slice(2), 2);
  if (/^[0-9a-f]+h$/i.test(body) && /[0-9]/.test(body[0])) return sign * parseInt(body.slice(0, -1), 16);
  if (/^[01]+b$/i.test(body)) return sign * parseInt(body.slice(0, -1), 2);
  if (/^[0-7]+o$/i.test(body)) return sign * parseInt(body.slice(0, -1), 8);
  if (/^[0-7]+q$/i.test(body)) return sign * parseInt(body.slice(0, -1), 8);
  if (/^-?\d+$/.test(t)) return sign * parseInt(body, 10);
  return null;
}

/** True when the text is a numeric literal (not an identifier). */
export function isLiteral(text: string): boolean {
  return parseNumber(text) !== null;
}

export type ExprTerm = { sign: 1 | -1; text: string };
export function splitExpression(text: string): ExprTerm[] {
  const terms: ExprTerm[] = [];
  let cur = "";
  let sign: 1 | -1 = 1;
  let inQuote: string | null = null;
  const push = () => {
    const t = cur.trim();
    if (t) terms.push({ sign, text: t });
    cur = "";
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuote) {
      cur += ch;
      if (ch === inQuote) inQuote = null;
      continue;
    }
    if (ch === "'" || ch === '"') {
      inQuote = ch;
      cur += ch;
      continue;
    }
    if ((ch === "+" || ch === "-") && cur.trim() !== "") {
      push();
      sign = ch === "-" ? -1 : 1;
      continue;
    }
    cur += ch;
  }
  push();
  return terms;
}

/**
 * Resolves an expression made of literals and labels, e.g. `TABLE+4`,
 * `0x10`, `-3`. Returns null when a term is not a known label.
 */
export function resolveExpression(text: string, labels: Record<string, number>): number | null {
  const terms = splitExpression(text);
  if (terms.length === 0) return null;
  let total = 0;
  for (const term of terms) {
    const lit = parseNumber(term.text);
    if (lit !== null) {
      total += term.sign * lit;
      continue;
    }
    const key = term.text.toLowerCase();
    if (key in labels) {
      total += term.sign * labels[key];
      continue;
    }
    return null;
  }
  return total;
}

const BASE_REGS = ["BX", "BP"];
const INDEX_REGS = ["SI", "DI"];

/**
 * Parses a memory operand: `es:[bx+si+4]`, `label`, `[bp-2]`, `byte ptr [bx]`.
 */
export function parseMemoryOperand(rawInput: string): { ok: true; operand: Extract<Operand, { type: "mem" }> } | { ok: false; error: string } {
  let text = rawInput.trim();
  let size: RegSize | null = null;

  const ptr = /^(byte|word|dword)\s+ptr\s+/i.exec(text);
  if (ptr) {
    size = ptr[1].toLowerCase() === "byte" ? 1 : 2;
    text = text.slice(ptr[0].length).trim();
  }

  let seg: string | null = null;
  const segMatch = /^([A-Za-z]{2})\s*:\s*(.+)$/.exec(text);
  if (segMatch) {
    const s = segMatch[1].toUpperCase();
    if (!SEG_REGS.includes(s)) return { ok: false, error: `Unknown segment register "${segMatch[1]}".` };
    seg = s;
    text = segMatch[2].trim();
  }

  if (!text.startsWith("[") || !text.endsWith("]")) {
    return { ok: false, error: `Memory operand must be enclosed in brackets, e.g. [bx+2] (got "${rawInput}").` };
  }
  const inner = text.slice(1, -1).trim();
  if (!inner) return { ok: false, error: "Empty memory operand." };

  const terms = splitExpression(inner);
  let base: string | null = null;
  let index: string | null = null;
  const dispParts: string[] = [];
  let label: string | null = null;

  for (const term of terms) {
    const upper = term.text.toUpperCase();
    if (isWordReg(upper)) {
      if (BASE_REGS.includes(upper)) {
        if (base) return { ok: false, error: `Two base registers in "${rawInput}" — use one of bx/bp.` };
        base = upper;
      } else if (INDEX_REGS.includes(upper)) {
        if (index) return { ok: false, error: `Two index registers in "${rawInput}" — use one of si/di.` };
        index = upper;
      } else {
        return { ok: false, error: `Register ${upper} cannot be used in a memory operand (bx, bp, si, di only).` };
      }
      continue;
    }
    if (isRegister(upper)) return { ok: false, error: `Register ${upper} cannot be used in a memory operand.` };
    dispParts.push(term.sign === -1 ? `-${term.text}` : `+${term.text}`);
    if (parseNumber(term.text) === null && !label) label = term.text;
  }

  const dispText = dispParts.join("").replace(/^\+/, "") || "0";
  return {
    ok: true,
    operand: {
      type: "mem",
      size: (size ?? 2) as RegSize,
      seg,
      base,
      index,
      dispText,
      disp: null,
      label,
      raw: rawInput.trim(),
    },
  };
}

/** Parses any operand string into a typed operand (labels resolved later). */
export function parseOperand(raw: string): { ok: true; operand: Operand } | { ok: false; error: string } {
  const text = raw.trim();
  if (!text) return { ok: false, error: "Missing operand." };

  const upper = text.toUpperCase();
  if (isRegister(upper)) {
    return {
      ok: true,
      operand: { type: "reg", name: upper, size: isByteReg(upper) ? 1 : isSegReg(upper) ? 2 : 2 },
    };
  }

  if (text.startsWith("[") || /^[A-Za-z]{2}\s*:/.test(text) || /^(byte|word|dword)\s+ptr/i.test(text)) {
    const mem = parseMemoryOperand(text);
    if (!mem.ok) return { ok: false, error: mem.error };
    return { ok: true, operand: mem.operand };
  }

  // Bare identifier (not a register) → its OFFSET as an immediate, which is
  // how MASM/TASM treat `mov dx, msg`. Use [msg] to read the contents.
  if (/^[A-Za-z_@?][\w@?]*$/.test(text)) {
    return {
      ok: true,
      operand: { type: "imm", text, value: null, label: text },
    };
  }

  return { ok: true, operand: { type: "imm", text, value: parseNumber(text), label: null } };
}

/** Splits a directive argument list (`db 1, 2, 'hi'`) into literal byte values. */
export function parseDirectiveValues(args: string, kind: "db" | "dw" | "dd"): { ok: true; bytes: number[] } | { ok: false; error: string } {
  const items = splitOperands(args);
  if (items.length === 0) return { ok: false, error: `${kind.toUpperCase()} requires at least one value.` };
  const bytes: number[] = [];
  for (const item of items) {
    const quoted = /^(['"])([\s\S]*)\1$/.exec(item.trim());
    if (quoted) {
      if (kind !== "db") return { ok: false, error: "String literals are only allowed with DB." };
      for (const ch of quoted[2]) bytes.push(ch.charCodeAt(0) & 0xff);
      continue;
    }
    const v = parseNumber(item);
    if (v === null) return { ok: false, error: `Cannot evaluate "${item}" — numeric literals only in data directives.` };
    if (kind === "db") bytes.push(v & 0xff);
    else if (kind === "dw") bytes.push(v & 0xff, (v >> 8) & 0xff);
    else bytes.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff);
  }
  return { ok: true, bytes };
}
