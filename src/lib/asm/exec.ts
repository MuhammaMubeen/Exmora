/**
 * BYTEFORGE — 8086 execution engine.
 *
 * Executes one instruction per `step()` call: effective-address calculation,
 * register / memory access, flag updates and IP advance are all performed
 * for real. `run()` executes until HLT, an error or the safety step limit,
 * which keeps an accidental infinite loop from freezing the browser.
 *
 * Documented, implemented interrupt services:
 *   INT 20h            — terminate program
 *   INT 21h / AH=01h   — NOT SUPPORTED (would read from stdin)
 *   INT 21h / AH=02h   — print character in DL
 *   INT 21h / AH=09h   — print '$'-terminated string at DS:DX
 *   INT 21h / AH=4Ch   — terminate with exit code in AL
 * Anything else raises a runtime error naming the interrupt.
 */

import {
  getReg,
  setReg,
  read8,
  write8,
  read16,
  write16,
  physical,
  push16,
  pop16,
  setAddFlags,
  setSubFlags,
  setLogicFlags,
  readString,
} from "./cpu";
import { inferSize } from "./assembler";
import type { CpuState, Insn, MemOperand, Operand, Unit } from "./types";

export const RUN_STEP_LIMIT = 200000;
const MAX_HISTORY = 400;

export type StepResult = { status: "ok" | "halt" | "error"; message?: string };

const addrIndexCache = new WeakMap<Unit, Map<number, number>>();

function addrIndex(unit: Unit): Map<number, number> {
  let map = addrIndexCache.get(unit);
  if (!map) {
    map = new Map();
    unit.instructions.forEach((insn, i) => map!.set(insn.addr, i));
    addrIndexCache.set(unit, map);
  }
  return map;
}

function insnSize(insn: Insn): 1 | 2 {
  return inferSize(insn.mnemonic, insn.operands);
}

function fail(message: string): StepResult {
  return { status: "error", message };
}

/* ---------------- effective addressing ---------------- */

function effectiveAddress(cpu: CpuState, op: MemOperand): { phys: number; offset: number; seg: number } {
  let offset = 0;
  if (op.base) offset += cpu.regs[op.base];
  if (op.index) offset += cpu.regs[op.index];
  offset += op.disp ?? 0;
  offset &= 0xffff;
  const segName = op.seg ?? (op.base === "BP" ? "SS" : "DS");
  const seg = cpu.regs[segName];
  return { phys: physical(seg, offset), offset, seg };
}

function readOperand(cpu: CpuState, op: Operand, size: 1 | 2): number {
  if (op.type === "reg") return getReg(cpu, op.name);
  if (op.type === "imm") return (op.value ?? 0) & (size === 1 ? 0xff : 0xffff);
  const { phys } = effectiveAddress(cpu, op);
  return size === 1 ? read8(cpu, phys, `read ${op.raw}`) : read16(cpu, phys, `read ${op.raw}`);
}

function writeOperand(cpu: CpuState, op: Operand, size: 1 | 2, value: number): StepResult {
  const v = value & (size === 1 ? 0xff : 0xffff);
  if (op.type === "imm") return fail("Cannot write to an immediate operand.");
  if (op.type === "reg") {
    setReg(cpu, op.name, v);
    cpu.bus = null;
    return { status: "ok" };
  }
  const { phys } = effectiveAddress(cpu, op);
  if (size === 1) write8(cpu, phys, v, `write ${op.raw}`);
  else write16(cpu, phys, v, `write ${op.raw}`);
  return { status: "ok" };
}

function requireSize(cpu: CpuState, insn: Insn): 1 | 2 {
  void cpu;
  return insnSize(insn);
}

/* ---------------- flags helpers ---------------- */

function flagCondition(cpu: CpuState, mnemonic: string): boolean {
  const { CF, ZF, SF, OF } = cpu.flags;
  switch (mnemonic) {
    case "je":
    case "jz":
      return ZF === 1;
    case "jne":
    case "jnz":
      return ZF === 0;
    case "jc":
      return CF === 1;
    case "jnc":
      return CF === 0;
    case "ja":
      return CF === 0 && ZF === 0;
    case "jae":
      return CF === 0;
    case "jb":
      return CF === 1;
    case "jbe":
      return CF === 1 || ZF === 1;
    case "jg":
      return SF === OF && ZF === 0;
    case "jge":
      return SF === OF;
    case "jl":
      return SF !== OF;
    case "jle":
      return SF !== OF || ZF === 1;
    default:
      return false;
  }
}

type ShiftKind = "shl" | "shr" | "sar" | "rol" | "ror" | "rcl" | "rcr";

function performShift(cpu: CpuState, kind: ShiftKind, value: number, rawCount: number, size: 1 | 2): number {
  const bits = size === 1 ? 8 : 16;
  const mask = size === 1 ? 0xff : 0xffff;
  const count = rawCount & 0x1f; // 80186+ behaviour, documented as our model
  if (count === 0) return value & mask;

  let v = value & mask;
  let cf = cpu.flags.CF;
  let of = cpu.flags.OF;

  for (let i = 0; i < count; i++) {
    const msb = (v >> (bits - 1)) & 1;
    const lsb = v & 1;
    switch (kind) {
      case "shl": {
        cf = msb as 0 | 1;
        v = (v << 1) & mask;
        break;
      }
      case "shr": {
        cf = lsb as 0 | 1;
        v = v >> 1;
        break;
      }
      case "sar": {
        cf = lsb as 0 | 1;
        const sign = msb ? mask ^ (mask >> 1) : 0;
        v = ((v >> 1) | sign) & mask;
        break;
      }
      case "rol": {
        cf = msb as 0 | 1;
        v = ((v << 1) | msb) & mask;
        break;
      }
      case "ror": {
        cf = lsb as 0 | 1;
        v = (v >> 1) | (lsb << (bits - 1));
        break;
      }
      case "rcl": {
        const out = msb as 0 | 1;
        v = ((v << 1) | cf) & mask;
        cf = out;
        break;
      }
      case "rcr": {
        const out = lsb as 0 | 1;
        v = (v >> 1) | (cf << (bits - 1));
        cf = out;
        break;
      }
    }
  }

  // overflow is architecturally defined for a count of 1
  if (count === 1) {
    const msb = (v >> (bits - 1)) & 1;
    if (kind === "shl") of = ((msb ^ cf) as 0 | 1);
    else if (kind === "shr") of = (((value & mask) >> (bits - 1)) & 1) as 0 | 1;
    else if (kind === "rol" || kind === "rcl") of = ((msb ^ cf) as 0 | 1);
    else if (kind === "ror" || kind === "rcr") of = (((v >> (bits - 1)) ^ (v >> (bits - 2))) & 1) as 0 | 1;
    else of = 0;
  }

  cpu.flags.CF = cf;
  cpu.flags.OF = of;
  cpu.flags.ZF = (v & mask) === 0 ? 1 : 0;
  cpu.flags.SF = ((v >> (bits - 1)) & 1) as 0 | 1;
  cpu.flags.PF = parityOf(v & mask);
  return v & mask;
}

function parityOf(v: number): 0 | 1 {
  let bits = 0;
  let x = v & 0xff;
  while (x) {
    bits ^= x & 1;
    x >>= 1;
  }
  return (1 - bits) as 0 | 1;
}

/* ---------------- interrupt services ---------------- */

function handleInterrupt(cpu: CpuState, number: number): StepResult {
  if (number === 0x20) {
    cpu.halted = true;
    return { status: "halt", message: "INT 20h — program terminated." };
  }
  if (number === 0x21) {
    const ah = (cpu.regs.AX >> 8) & 0xff;
    if (ah === 0x09) {
      const text = readString(cpu, cpu.regs.DS, cpu.regs.DX);
      cpu.output += text;
      return { status: "ok" };
    }
    if (ah === 0x02) {
      const dl = cpu.regs.DX & 0xff;
      cpu.output += String.fromCharCode(dl);
      return { status: "ok" };
    }
    if (ah === 0x4c) {
      cpu.halted = true;
      cpu.exitCode = cpu.regs.AX & 0xff;
      return { status: "halt", message: `INT 21h / AH=4Ch — program exited with code ${cpu.exitCode}.` };
    }
    if (ah === 0x01) {
      return fail("INT 21h / AH=01h (read character) is not implemented — this laboratory has no standard input.");
    }
    return fail(`INT 21h with AH=${ah.toString(16).toUpperCase().padStart(2, "0")}h is not a documented service of this model. Supported: 01h (unsupported), 02h, 09h, 4Ch.`);
  }
  return fail(`INT ${number.toString(16).toUpperCase()}h is not implemented. Supported interrupts: 20h and 21h (services 02h, 09h, 4Ch).`);
}

/* ---------------- single instruction ---------------- */

export function step(cpu: CpuState, unit: Unit): StepResult {
  if (cpu.halted) return { status: "halt", message: "CPU is halted." };
  if (cpu.error) return { status: "error", message: cpu.error };

  const index = addrIndex(unit).get(cpu.ip);
  if (index === undefined) {
    const msg = `Instruction pointer ${cpu.ip.toString(16).toUpperCase().padStart(4, "0")}h does not match any assembled instruction (did the program fall through the end?).`;
    cpu.error = msg;
    cpu.halted = true;
    return fail(msg);
  }

  const insn = unit.instructions[index];
  const size = insnSize(insn);
  const nextAddr = (insn.addr + insn.size) & 0xffff;

  cpu.currentLine = insn.line;
  if (cpu.history.length >= MAX_HISTORY) cpu.history.shift();
  cpu.history.push({ line: insn.line, text: insn.text, pc: cpu.ip });
  cpu.bus = null;
  cpu.steps += 1;

  const [d, s] = insn.operands;
  const m = insn.mnemonic;
  let jumpTo: number | null = null;
  let advance = true;

  const binOp = (fn: (a: number, b: number) => number, carryIn = 0): StepResult => {
    if (!d || !s) return fail(`${m.toUpperCase()} requires two operands.`);
    const a = readOperand(cpu, d, size);
    const b = readOperand(cpu, s, size);
    if (m === "adc" || m === "sbb") {
      const cin = cpu.flags.CF;
      const res = m === "adc" ? setAddFlags(cpu, a, b, cin, size) : setSubFlags(cpu, a, b + cin, size);
      return writeOperand(cpu, d, size, res.result);
    }
    const res = fn(a, b);
    return writeOperand(cpu, d, size, res);
  };

  switch (m) {
    case "nop":
      break;

    case "hlt":
      cpu.halted = true;
      cpu.steps -= 1;
      return { status: "halt", message: "HLT — CPU stopped." };

    case "cli":
      cpu.flags.IF = 0;
      break;
    case "sti":
      cpu.flags.IF = 1;
      break;
    case "cld":
      cpu.flags.DF = 0;
      break;
    case "std":
      cpu.flags.DF = 1;
      break;
    case "stc":
      cpu.flags.CF = 1;
      break;
    case "clc":
      cpu.flags.CF = 0;
      break;
    case "cmc":
      cpu.flags.CF = cpu.flags.CF === 1 ? 0 : 1;
      break;

    case "mov": {
      if (!d || !s) return fail("MOV requires two operands.");
      const value = readOperand(cpu, s, size);
      const w = writeOperand(cpu, d, size, value);
      if (w.status === "error") return w;
      break;
    }

    case "xchg": {
      if (!d || !s) return fail("XCHG requires two operands.");
      const a = readOperand(cpu, d, size);
      const b = readOperand(cpu, s, size);
      const wa = writeOperand(cpu, d, size, b);
      if (wa.status === "error") return wa;
      const wb = writeOperand(cpu, s, size, a);
      if (wb.status === "error") return wb;
      break;
    }

    case "lea": {
      if (!d || !s || s.type !== "mem") return fail("LEA requires a memory operand.");
      const { offset } = effectiveAddress(cpu, s);
      if (d.type !== "reg") return fail("LEA destination must be a register.");
      setReg(cpu, d.name, offset);
      break;
    }

    case "push": {
      if (!d) return fail("PUSH requires one operand.");
      if (d.type === "reg" && d.size === 1) return fail("PUSH operates on 16-bit operands only.");
      push16(cpu, readOperand(cpu, d, 2));
      break;
    }

    case "pop": {
      if (!d) return fail("POP requires one operand.");
      if (d.type === "reg" && d.size === 1) return fail("POP operates on 16-bit operands only.");
      const value = pop16(cpu);
      const w = writeOperand(cpu, d, 2, value);
      if (w.status === "error") return w;
      break;
    }

    case "add":
    case "adc": {
      const r = binOp((a, b) => setAddFlags(cpu, a, b, m === "adc" ? cpu.flags.CF : 0, size).result);
      if (r.status === "error") return r;
      break;
    }

    case "sub":
    case "sbb": {
      if (!d || !s) return fail(`${m.toUpperCase()} requires two operands.`);
      const a = readOperand(cpu, d, size);
      const b = readOperand(cpu, s, size);
      const bEff = m === "sbb" ? b + cpu.flags.CF : b;
      const res = setSubFlags(cpu, a, bEff, size);
      const w = writeOperand(cpu, d, size, res.result);
      if (w.status === "error") return w;
      break;
    }

    case "cmp": {
      if (!d || !s) return fail("CMP requires two operands.");
      const a = readOperand(cpu, d, size);
      const b = readOperand(cpu, s, size);
      setSubFlags(cpu, a, b, size);
      break;
    }

    case "test": {
      if (!d || !s) return fail("TEST requires two operands.");
      const a = readOperand(cpu, d, size);
      const b = readOperand(cpu, s, size);
      setLogicFlags(cpu, a & b, size);
      break;
    }

    case "inc":
    case "dec": {
      if (!d) return fail(`${m.toUpperCase()} requires one operand.`);
      const before = readOperand(cpu, d, size);
      const savedCF = cpu.flags.CF;
      const res = m === "inc" ? setAddFlags(cpu, before, 1, 0, size) : setSubFlags(cpu, before, 1, size);
      cpu.flags.CF = savedCF; // INC/DEC deliberately preserve the carry flag
      const w = writeOperand(cpu, d, size, res.result);
      if (w.status === "error") return w;
      break;
    }

    case "neg": {
      if (!d) return fail("NEG requires one operand.");
      const v = readOperand(cpu, d, size);
      const res = setSubFlags(cpu, 0, v, size);
      const w = writeOperand(cpu, d, size, res.result);
      if (w.status === "error") return w;
      break;
    }

    case "not": {
      if (!d) return fail("NOT requires one operand.");
      const v = readOperand(cpu, d, size);
      const w = writeOperand(cpu, d, size, ~v);
      if (w.status === "error") return w;
      break; // NOT leaves flags unchanged
    }

    case "and":
    case "or":
    case "xor": {
      if (!d || !s) return fail(`${m.toUpperCase()} requires two operands.`);
      const a = readOperand(cpu, d, size);
      const b = readOperand(cpu, s, size);
      const res = m === "and" ? a & b : m === "or" ? a | b : a ^ b;
      setLogicFlags(cpu, res, size);
      const w = writeOperand(cpu, d, size, res);
      if (w.status === "error") return w;
      break;
    }

    case "mul":
    case "imul": {
      if (!d) return fail(`${m.toUpperCase()} requires one operand.`);
      const src = readOperand(cpu, d, size);
      if (size === 1) {
        const a = cpu.regs.AX & 0xff;
        const product = m === "mul" ? a * src : (a << 24 >> 24) * (src << 24 >> 24);
        const unsigned = product & 0xffff;
        cpu.regs.AX = unsigned & 0xffff;
        const high = (unsigned >> 8) & 0xff;
        cpu.flags.CF = high !== 0 ? 1 : 0;
        cpu.flags.OF = high !== 0 ? 1 : 0;
        cpu.flags.ZF = 0;
        cpu.flags.SF = (unsigned & 0x8000) ? 1 : 0;
        cpu.flags.PF = parityOf(unsigned);
      } else {
        const a = cpu.regs.AX;
        const sa = a << 16 >> 16;
        const sb = src << 16 >> 16;
        const product = m === "mul" ? a * src : sa * sb;
        const full = product >>> 0; // up to 32 bits
        const lo = full & 0xffff;
        const hi = (full >>> 16) & 0xffff;
        cpu.regs.AX = lo;
        cpu.regs.DX = hi;
        cpu.flags.CF = hi !== 0 ? 1 : 0;
        cpu.flags.OF = hi !== 0 ? 1 : 0;
        cpu.flags.ZF = 0;
        cpu.flags.SF = (hi & 0x8000) ? 1 : 0;
        cpu.flags.PF = parityOf(lo);
      }
      break;
    }

    case "div":
    case "idiv": {
      if (!d) return fail(`${m.toUpperCase()} requires one operand.`);
      const divisor = readOperand(cpu, d, size);
      if (divisor === 0) {
        cpu.error = "Divide error: divisor is zero.";
        cpu.halted = true;
        return fail(cpu.error);
      }
      if (size === 1) {
        const dividend = cpu.regs.AX & 0xffff;
        const signed = m === "idiv" ? (dividend << 16 >> 16) : dividend;
        const dvs = m === "idiv" ? (divisor << 24 >> 24) : divisor;
        const q = Math.trunc(signed / dvs);
        const r = signed - q * dvs;
        if (q > 255 || q < -128) {
          cpu.error = "Divide overflow: quotient does not fit in AL.";
          cpu.halted = true;
          return fail(cpu.error);
        }
        cpu.regs.AX = (((r & 0xff) << 8) | (q & 0xff)) & 0xffff;
      } else {
        const lo = cpu.regs.AX;
        const hi = cpu.regs.DX;
        const dividend = (hi << 16) | lo;
        const signed = m === "idiv" ? (dividend << 0 >> 0) : (hi >>> 0) * 65536 + lo;
        const dvs = m === "idiv" ? (src16(divisor)) : divisor;
        const q = Math.trunc(signed / dvs);
        const r = signed - q * dvs;
        if (q > 65535 || q < -32768) {
          cpu.error = "Divide overflow: quotient does not fit in AX.";
          cpu.halted = true;
          return fail(cpu.error);
        }
        cpu.regs.AX = q & 0xffff;
        cpu.regs.DX = r & 0xffff;
      }
      cpu.flags.CF = 0;
      cpu.flags.OF = 0;
      break;
    }

    case "shl":
    case "shr":
    case "sar":
    case "sal":
    case "rol":
    case "ror":
    case "rcl":
    case "rcr": {
      if (!d || !s) return fail(`${m.toUpperCase()} requires a value and a count.`);
      const value = readOperand(cpu, d, size);
      const count = readOperand(cpu, s, 1);
      const kind: ShiftKind = m === "sal" ? "shl" : (m as ShiftKind);
      const result = performShift(cpu, kind, value, count, size);
      const w = writeOperand(cpu, d, size, result);
      if (w.status === "error") return w;
      break;
    }

    case "jmp": {
      if (!d) return fail("JMP requires one target.");
      if (d.type === "imm" && d.value != null) jumpTo = d.value & 0xffff;
      else {
        const target = readOperand(cpu, d, 2);
        jumpTo = target & 0xffff;
      }
      break;
    }

    case "je":
    case "jz":
    case "jne":
    case "jnz":
    case "jc":
    case "jnc":
    case "ja":
    case "jae":
    case "jb":
    case "jbe":
    case "jg":
    case "jge":
    case "jl":
    case "jle": {
      if (!d) return fail(`${m.toUpperCase()} requires a target.`);
      if (flagCondition(cpu, m)) {
        if (d.type === "imm" && d.value != null) jumpTo = d.value & 0xffff;
        else jumpTo = readOperand(cpu, d, 2) & 0xffff;
      }
      break;
    }

    case "loop":
    case "loope":
    case "loopne": {
      if (!d) return fail("LOOP requires a target.");
      cpu.regs.CX = (cpu.regs.CX - 1) & 0xffff;
      let take = cpu.regs.CX !== 0;
      if (m === "loope") take = take && cpu.flags.ZF === 1;
      if (m === "loopne") take = take && cpu.flags.ZF === 0;
      if (take) {
        if (d.type === "imm" && d.value != null) jumpTo = d.value & 0xffff;
        else jumpTo = readOperand(cpu, d, 2) & 0xffff;
      }
      break;
    }

    case "call": {
      if (!d) return fail("CALL requires a target.");
      push16(cpu, nextAddr);
      if (d.type === "imm" && d.value != null) jumpTo = d.value & 0xffff;
      else jumpTo = readOperand(cpu, d, 2) & 0xffff;
      break;
    }

    case "ret": {
      cpu.ip = pop16(cpu);
      advance = false;
      const inside = unit.instructions.some((i) => i.addr === cpu.ip);
      if (!inside) {
        cpu.halted = true;
        cpu.error = `RET popped ${cpu.ip.toString(16).toUpperCase()}h, which is not an instruction address — the stack is unbalanced.`;
        return fail(cpu.error);
      }
      break;
    }

    case "int": {
      if (!d || d.type !== "imm" || d.value == null) return fail("INT requires a numeric interrupt number.");
      const res = handleInterrupt(cpu, d.value);
      if (res.status === "error") {
        cpu.error = res.message ?? "Interrupt error.";
        cpu.halted = true;
        return res;
      }
      if (res.status === "halt") return res;
      break;
    }

    default:
      cpu.error = `Instruction ${m.toUpperCase()} is declared but not implemented.`;
      cpu.halted = true;
      return fail(cpu.error);
  }

  if (jumpTo !== null) {
    cpu.ip = jumpTo & 0xffff;
  } else if (advance) {
    cpu.ip = nextAddr;
  }

  // fell off the end of the program?
  if (jumpTo === null || advance) {
    if (!unit.instructions.some((i) => i.addr === cpu.ip) && !cpu.halted) {
      cpu.halted = true;
      cpu.error = "Execution ran past the end of the program (missing HLT?).";
      return { status: "error", message: cpu.error };
    }
  }

  return { status: "ok" };
}

function src16(v: number): number {
  return v << 16 >> 16;
}

/** Executes until halt, error or `maxSteps` (infinite-loop protection). */
export function run(cpu: CpuState, unit: Unit, maxSteps = RUN_STEP_LIMIT): StepResult {
  while (!cpu.halted && !cpu.error) {
    if (cpu.steps >= maxSteps) {
      cpu.error = `Step limit of ${maxSteps} reached — possible infinite loop. Use STEP to inspect the state.`;
      cpu.halted = true;
      return { status: "error", message: cpu.error };
    }
    const res = step(cpu, unit);
    if (res.status !== "ok") return res;
  }
  return cpu.error ? { status: "error", message: cpu.error } : { status: "halt", message: "Halted." };
}

export { requireSize };
