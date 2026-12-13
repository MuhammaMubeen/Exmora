/**
 * BYTEFORGE — two-pass assembler for the educational 8086 subset.
 *
 * Pass 1 walks the source, assigns offsets to labels and directives and
 * computes each instruction's byte size. Pass 2 resolves label references
 * inside immediates and memory operands and reports undefined symbols with
 * the offending line number.
 *
 * Supported directives: DB, DW, DD (values and strings for DB).
 * Unsupported syntax is reported as an error instead of being ignored.
 */

import { parseDirectiveValues, parseOperand, splitLine, splitOperands, resolveExpression, parseNumber, isLiteral } from "./parse";
import type { AsmError, Insn, Operand, Unit } from "./types";
import { DEFAULT_IP } from "./types";

type OpSpec = { min: number; max: number };

export const INSTRUCTION_TABLE: Record<string, OpSpec> = {
  mov: { min: 2, max: 2 },
  xchg: { min: 2, max: 2 },
  lea: { min: 2, max: 2 },
  push: { min: 1, max: 1 },
  pop: { min: 1, max: 1 },

  add: { min: 2, max: 2 },
  adc: { min: 2, max: 2 },
  sub: { min: 2, max: 2 },
  sbb: { min: 2, max: 2 },
  inc: { min: 1, max: 1 },
  dec: { min: 1, max: 1 },
  mul: { min: 1, max: 1 },
  imul: { min: 1, max: 1 },
  div: { min: 1, max: 1 },
  idiv: { min: 1, max: 1 },
  neg: { min: 1, max: 1 },
  cmp: { min: 2, max: 2 },

  and: { min: 2, max: 2 },
  or: { min: 2, max: 2 },
  xor: { min: 2, max: 2 },
  not: { min: 1, max: 1 },
  test: { min: 2, max: 2 },

  shl: { min: 2, max: 2 },
  shr: { min: 2, max: 2 },
  sar: { min: 2, max: 2 },
  rol: { min: 2, max: 2 },
  ror: { min: 2, max: 2 },
  rcl: { min: 2, max: 2 },
  rcr: { min: 2, max: 2 },
  sal: { min: 2, max: 2 },

  jmp: { min: 1, max: 1 },
  je: { min: 1, max: 1 },
  jz: { min: 1, max: 1 },
  jne: { min: 1, max: 1 },
  jnz: { min: 1, max: 1 },
  jc: { min: 1, max: 1 },
  jnc: { min: 1, max: 1 },
  ja: { min: 1, max: 1 },
  jae: { min: 1, max: 1 },
  jb: { min: 1, max: 1 },
  jbe: { min: 1, max: 1 },
  jg: { min: 1, max: 1 },
  jge: { min: 1, max: 1 },
  jl: { min: 1, max: 1 },
  jle: { min: 1, max: 1 },
  call: { min: 1, max: 1 },
  ret: { min: 0, max: 0 },
  loop: { min: 1, max: 1 },
  loope: { min: 1, max: 1 },
  loopne: { min: 1, max: 1 },

  nop: { min: 0, max: 0 },
  hlt: { min: 0, max: 0 },
  int: { min: 1, max: 1 },
  cli: { min: 0, max: 0 },
  sti: { min: 0, max: 0 },
  cld: { min: 0, max: 0 },
  std: { min: 0, max: 0 },
  stc: { min: 0, max: 0 },
  clc: { min: 0, max: 0 },
  cmc: { min: 0, max: 0 },
};

const DIRECTIVES = new Set(["db", "dw", "dd"]);

/** Mnemonics whose operands are always 16-bit. */
const WORD_ONLY = new Set(["push", "pop", "call", "jmp", "loop", "loope", "loopne", "ret"]);
/** Mnemonics that operate on a single operand of either size. */
const UNARY = new Set(["inc", "dec", "neg", "not", "mul", "imul", "div", "idiv"]);

export type SizeHint = 1 | 2;

/** Infers the operand size (1 = byte, 2 = word) from mnemonic + operands. */
export function inferSize(mnemonic: string, operands: Operand[]): SizeHint {
  if (mnemonic.endsWith(".byte")) return 1;
  if (mnemonic.endsWith(".word")) return 2;
  if (WORD_ONLY.has(mnemonic)) return 2;

  const reg = operands.find((o) => o.type === "reg");
  if (reg && reg.type === "reg") return reg.size;

  const mem = operands.find((o) => o.type === "mem") as { type: "mem"; size: SizeHint; dispText: string; raw: string } | undefined;
  if (mem && /^(byte|word|dword)\s+ptr/i.test(mem.raw)) return mem.size;

  if (operands.some((o) => o.type === "imm")) return 2;
  if (mem) return 2;
  return 2;
}

function instructionSize(mnemonic: string, operands: Operand[]): number {
  const size = inferSize(mnemonic, operands);
  let bytes = 1; // opcode byte (educational approximation of the real encoding)
  for (const op of operands) {
    if (op.type === "reg") bytes += 1;
    else if (op.type === "imm") bytes += size === 1 ? 1 : 2;
    else {
      // memory: mod/reg/rm + optional displacement
      const parts = (op.base ? 1 : 0) + (op.index ? 1 : 0);
      bytes += parts >= 2 ? 4 : 3;
    }
  }
  return bytes;
}

/** Validates operand count / rough shape for a mnemonic. */
function checkOperands(mnemonic: string, operands: Operand[], line: number): string | null {
  const spec = INSTRUCTION_TABLE[mnemonic];
  if (!spec) return null; // handled by caller
  if (operands.length < spec.min || operands.length > spec.max) {
    const want = spec.min === spec.max ? `${spec.min}` : `${spec.min}–${spec.max}`;
    return `Line ${line}: ${mnemonic.toUpperCase()} expects ${want} operand(s), got ${operands.length}.`;
  }
  const [a, b] = operands;
  if (b && a.type === "imm" && b.type !== "imm") {
    // destination must not be an immediate
    if (!(mnemonic === "int")) return `Line ${line}: the destination of ${mnemonic.toUpperCase()} cannot be an immediate value.`;
  }
  if (mnemonic === "lea" && (!b || b.type !== "mem")) {
    return `Line ${line}: LEA requires a memory operand as its source.`;
  }
  if (mnemonic === "int" && a.type === "imm" && (a.value == null || a.value < 0 || a.value > 255)) {
    return `Line ${line}: INT requires an 8-bit interrupt number.`;
  }
  if (UNARY.has(mnemonic) && a.type === "imm") {
    return `Line ${line}: ${mnemonic.toUpperCase()} cannot operate on an immediate value.`;
  }
  if ((mnemonic === "mul" || mnemonic === "imul" || mnemonic === "div" || mnemonic === "idiv") && a.type === "reg" && a.size === 2 && a.name === "AX") {
    return null;
  }
  if ((mnemonic === "shl" || mnemonic === "shr" || mnemonic === "sar" || mnemonic === "rol" || mnemonic === "ror" || mnemonic === "rcl" || mnemonic === "rcr" || mnemonic === "sal") && b) {
    const okCount = b.type === "imm" || (b.type === "reg" && b.name === "CL");
    if (!okCount) return `Line ${line}: shift count must be an immediate or CL (got ${b.type === "reg" ? b.name : "an expression"}).`;
  }
  return null;
}

/**
 * Assembles source text into an executable unit.
 * Collects syntax errors instead of throwing so the editor can list them all.
 */
export function assemble(source: string, startAddr: number = DEFAULT_IP): Unit {
  const errors: AsmError[] = [];
  const instructions: Insn[] = [];
  const data: Unit["data"] = [];
  const labels: Record<string, number> = {};
  const rawLines = source.split(/\r?\n/);

  let addr = startAddr;
  let pendingLabels: { name: string; line: number }[] = [];

  const defineLabel = (name: string, line: number) => {
    const key = name.toLowerCase();
    if (key in labels) errors.push({ line, message: `Duplicate label "${name}".` });
    labels[key] = addr;
  };

  /* ---------------- pass 1: addresses and structure ---------------- */
  rawLines.forEach((raw, idx) => {
    const line = idx + 1;
    const { label, mnemonic, rest } = splitLine(raw);
    if (label) pendingLabels.push({ name: label, line });

    if (!mnemonic) {
      if (pendingLabels.length && !label) {
        // a label on its own line with no instruction: still defined
      }
      return;
    }

    // apply any pending labels at the current address
    for (const p of pendingLabels) defineLabel(p.name, p.line);
    pendingLabels = [];

    const base = mnemonic.split(".")[0].toLowerCase();

    if (DIRECTIVES.has(base)) {
      const parsed = parseDirectiveValues(rest, base as "db" | "dw" | "dd");
      if (!parsed.ok) {
        errors.push({ line, message: parsed.error });
        return;
      }
      data.push({ line, addr, kind: base as "db" | "dw" | "dd", bytes: parsed.bytes, text: raw.trim() });
      addr += parsed.bytes.length;
      return;
    }

    if (!INSTRUCTION_TABLE[base]) {
      errors.push({ line, message: `Unknown instruction or directive "${mnemonic}".` });
      return;
    }

    const parts = splitOperands(rest);
    const operands: Operand[] = [];
    let bad = false;
    for (const p of parts) {
      const parsed = parseOperand(p);
      if (!parsed.ok) {
        errors.push({ line, message: parsed.error });
        bad = true;
        continue;
      }
      operands.push(parsed.operand);
    }
    if (bad) return;

    const spec = INSTRUCTION_TABLE[base];
    if (operands.length < spec.min || operands.length > spec.max) {
      const msg = checkOperands(base, operands, line);
      if (msg) errors.push({ line, message: msg });
      return;
    }

    // apply inferred memory sizes
    const size = inferSize(base, operands);
    for (const op of operands) if (op.type === "mem") op.size = size;

    const sizeMsg = checkOperands(base, operands, line);
    if (sizeMsg) {
      errors.push({ line, message: sizeMsg });
      return;
    }

    const insn: Insn = {
      line,
      addr,
      mnemonic: base,
      operands,
      size: instructionSize(base, operands),
      text: raw.trim(),
    };
    instructions.push(insn);
    addr += insn.size;
  });

  for (const p of pendingLabels) defineLabel(p.name, p.line);

  /* ---------------- pass 2: resolve symbols ---------------- */
  for (const insn of instructions) {
    for (let i = 0; i < insn.operands.length; i++) {
      const op = insn.operands[i];
      if (op.type === "imm") {
        if (op.value == null) {
          const resolved = resolveExpression(op.text, labels);
          if (resolved == null) {
            if (isLiteral(op.text)) {
              errors.push({ line: insn.line, message: `Cannot evaluate "${op.text}".` });
            } else {
              errors.push({ line: insn.line, message: `Undefined symbol "${op.text}" in operand ${i + 1}.` });
            }
            continue;
          }
          op.value = resolved;
        }
        continue;
      }
      if (op.type === "mem") {
        const resolved = resolveExpression(op.dispText, labels);
        if (resolved == null) {
          if (op.label && parseNumber(op.label) == null) {
            errors.push({ line: insn.line, message: `Undefined symbol "${op.label}" in memory operand ${i + 1}.` });
          } else {
            errors.push({ line: insn.line, message: `Cannot evaluate displacement "${op.dispText}".` });
          }
          continue;
        }
        op.disp = resolved;
      }
    }

    // register/memory size consistency (e.g. MOV AL, BX)
    // shift/rotate count operands (CL) are exempt: they are not data operands
    const SHIFT_MNEMONICS = new Set(["shl", "shr", "sal", "sar", "rol", "ror", "rcl", "rcr"]);
    const [d, s] = insn.operands;
    if (d && s && d.type === "reg" && s.type === "reg" && d.size !== s.size && !SHIFT_MNEMONICS.has(insn.mnemonic)) {
      errors.push({
        line: insn.line,
        message: `Register size mismatch: ${d.name} (${d.size * 8}-bit) and ${s.name} (${s.size * 8}-bit).`,
      });
    }
    if (d && s && d.type === "reg" && s.type === "imm" && s.value != null) {
      const limit = d.size === 1 ? 0xff : 0xffff;
      const signedMin = d.size === 1 ? -128 : -32768;
      if (s.value > limit || s.value < signedMin) {
        errors.push({ line: insn.line, message: `Immediate ${s.value} does not fit in ${d.size * 8} bits.` });
      }
    }
  }

  return { instructions, data, labels, errors, startAddr };
}

export function unitSummary(u: Unit): string {
  return `${u.instructions.length} instructions, ${u.data.length} data block(s), ${Object.keys(u.labels).length} label(s)`;
}
