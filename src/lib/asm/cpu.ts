/**
 * BYTEFORGE — 8086 CPU state, memory model and flag helpers.
 *
 * Educational model (documented in the README):
 *  - 1 MiB physical memory addressed as (segment << 4) + offset, truncated
 *    to 20 bits, exactly like the real 8086 address adder.
 *  - Programs load in a single .COM-style segment: CS = DS = SS = ES by
 *    default, IP starts at the program origin, the stack grows down from
 *    offset FFFEh.
 *  - 8-bit registers (AH/AL/…) are views over their 16-bit parent, so a
 *    write to AL updates AX correctly.
 */

import type { BusEvent, CpuState, Flags, Unit } from "./types";
import { DEFAULT_CS, DEFAULT_IP, STACK_TOP } from "./types";

export const MEMORY_SIZE = 0x100000; // 1 MiB

export const REG8_PARENT: Record<string, [string, number]> = {
  AH: ["AX", 8],
  AL: ["AX", 0],
  BH: ["BX", 8],
  BL: ["BX", 0],
  CH: ["CX", 8],
  CL: ["CX", 0],
  DH: ["DX", 8],
  DL: ["DX", 0],
};

export function createCpu(): CpuState {
  const flags: Flags = { CF: 0, ZF: 0, SF: 0, OF: 0, PF: 0, AF: 0, IF: 1, DF: 0 };
  return {
    regs: {
      AX: 0, BX: 0, CX: 0, DX: 0,
      SP: STACK_TOP, BP: 0, SI: 0, DI: 0,
      CS: DEFAULT_CS, DS: DEFAULT_CS, SS: DEFAULT_CS, ES: DEFAULT_CS,
    },
    ip: DEFAULT_IP,
    flags,
    memory: new Uint8Array(MEMORY_SIZE),
    halted: false,
    waiting: false,
    output: "",
    steps: 0,
    error: null,
    currentLine: null,
    bus: null,
    history: [],
    exitCode: null,
  };
}

/* ---------------- registers ---------------- */

export function getReg(cpu: CpuState, name: string): number {
  const upper = name.toUpperCase();
  const parent = REG8_PARENT[upper];
  if (parent) {
    const [base, shift] = parent;
    return (cpu.regs[base] >> shift) & 0xff;
  }
  if (upper === "IP") return cpu.ip;
  if (upper in cpu.regs) return cpu.regs[upper] & 0xffff;
  throw new Error(`Unknown register "${name}".`);
}

export function setReg(cpu: CpuState, name: string, value: number): void {
  const upper = name.toUpperCase();
  const parent = REG8_PARENT[upper];
  if (parent) {
    const [base, shift] = parent;
    const v = value & 0xff;
    const cleared = cpu.regs[base] & ~(0xff << shift);
    cpu.regs[base] = (cleared | (v << shift)) & 0xffff;
    return;
  }
  if (upper === "IP") {
    cpu.ip = value & 0xffff;
    return;
  }
  if (upper in cpu.regs) {
    cpu.regs[upper] = value & 0xffff;
    return;
  }
  throw new Error(`Unknown register "${name}".`);
}

/* ---------------- memory ---------------- */

export function physical(seg: number, offset: number): number {
  return (((seg << 4) + offset) & 0xfffff) % MEMORY_SIZE;
}

export function read8(cpu: CpuState, address: number, note = "memory read"): number {
  const a = address % MEMORY_SIZE;
  const value = cpu.memory[a];
  cpu.bus = { kind: "read", address: a, value, size: 1, note };
  return value;
}

export function write8(cpu: CpuState, address: number, value: number, note = "memory write"): void {
  const a = address % MEMORY_SIZE;
  const v = value & 0xff;
  cpu.memory[a] = v;
  cpu.bus = { kind: "write", address: a, value: v, size: 1, note };
}

/** Little-endian 16-bit read, exactly like the 8086. */
export function read16(cpu: CpuState, address: number, note = "word read"): number {
  const lo = read8(cpu, address, note);
  const hi = read8(cpu, (address + 1) % MEMORY_SIZE, note);
  return ((hi << 8) | lo) & 0xffff;
}

export function write16(cpu: CpuState, address: number, value: number, note = "word write"): void {
  write8(cpu, address, value & 0xff, note);
  write8(cpu, (address + 1) % MEMORY_SIZE, (value >> 8) & 0xff, note);
}

/* ---------------- stack ---------------- */

export function push16(cpu: CpuState, value: number): void {
  const sp = (cpu.regs.SP - 2) & 0xffff;
  cpu.regs.SP = sp;
  write16(cpu, physical(cpu.regs.SS, sp), value, "stack push");
}

export function pop16(cpu: CpuState): number {
  const sp = cpu.regs.SP;
  const value = read16(cpu, physical(cpu.regs.SS, sp), "stack pop");
  cpu.regs.SP = (sp + 2) & 0xffff;
  return value;
}

/* ---------------- flags ---------------- */

function parity(v: number): 0 | 1 {
  let bits = 0;
  let x = v & 0xff;
  while (x) {
    bits ^= x & 1;
    x >>= 1;
  }
  return (1 - bits) as 0 | 1; // even parity → PF = 1
}

export function setLogicFlags(cpu: CpuState, result: number, size: number): void {
  const mask = size === 1 ? 0xff : 0xffff;
  const signBit = size === 1 ? 0x80 : 0x8000;
  const r = result & mask;
  cpu.flags.CF = 0;
  cpu.flags.OF = 0;
  cpu.flags.ZF = r === 0 ? 1 : 0;
  cpu.flags.SF = (r & signBit) ? 1 : 0;
  cpu.flags.PF = parity(r);
  cpu.flags.AF = 0;
}

/** Flags for addition; returns the stored result and carry-out. */
export function setAddFlags(cpu: CpuState, a: number, b: number, cin: number, size: number): { result: number; cf: 0 | 1; of: 0 | 1 } {
  const mask = size === 1 ? 0xff : 0xffff;
  const signBit = size === 1 ? 0x80 : 0x8000;
  const total = a + b + cin;
  const result = total & mask;
  const cf = (total > mask ? 1 : 0) as 0 | 1;
  const of = (((~(a ^ b)) & (a ^ result) & signBit) !== 0 ? 1 : 0) as 0 | 1;
  cpu.flags.CF = cf;
  cpu.flags.OF = of;
  cpu.flags.ZF = result === 0 ? 1 : 0;
  cpu.flags.SF = (result & signBit) ? 1 : 0;
  cpu.flags.PF = parity(result);
  cpu.flags.AF = ((a ^ b ^ result) & 0x10) !== 0 ? 1 : 0;
  return { result, cf, of };
}

/** Flags for subtraction (a − b), including borrow semantics. */
export function setSubFlags(cpu: CpuState, a: number, b: number, size: number): { result: number; cf: 0 | 1; of: 0 | 1 } {
  const mask = size === 1 ? 0xff : 0xffff;
  const signBit = size === 1 ? 0x80 : 0x8000;
  const diff = a - b;
  const result = diff & mask;
  const cf = (a < b ? 1 : 0) as 0 | 1;
  const of = ((((a ^ b) & (a ^ result) & signBit) !== 0) ? 1 : 0) as 0 | 1;
  cpu.flags.CF = cf;
  cpu.flags.OF = of;
  cpu.flags.ZF = result === 0 ? 1 : 0;
  cpu.flags.SF = (result & signBit) ? 1 : 0;
  cpu.flags.PF = parity(result);
  cpu.flags.AF = ((a ^ b ^ result) & 0x10) !== 0 ? 1 : 0;
  return { result, cf, of };
}

export function flagsToString(f: Flags): string {
  return `${f.CF}${f.ZF}${f.SF}${f.OF}${f.PF}${f.AF}${f.IF}${f.DF}`;
}

/* ---------------- program loading ---------------- */

/** Resets CPU state and writes the assembled unit into memory. */
export function loadUnit(cpu: CpuState, unit: Unit): void {
  cpu.memory.fill(0);
  cpu.regs = {
    AX: 0, BX: 0, CX: 0, DX: 0,
    SP: STACK_TOP, BP: 0, SI: 0, DI: 0,
    CS: cpu.regs.CS ?? DEFAULT_CS,
    DS: cpu.regs.DS ?? DEFAULT_CS,
    SS: cpu.regs.SS ?? DEFAULT_CS,
    ES: cpu.regs.ES ?? DEFAULT_CS,
  };
  cpu.ip = unit.startAddr;
  cpu.flags = { CF: 0, ZF: 0, SF: 0, OF: 0, PF: 0, AF: 0, IF: 1, DF: 0 };
  cpu.halted = false;
  cpu.waiting = false;
  cpu.output = "";
  cpu.steps = 0;
  cpu.error = null;
  cpu.currentLine = unit.instructions.find((i) => i.addr === unit.startAddr)?.line ?? null;
  cpu.bus = null;
  cpu.history = [];
  cpu.exitCode = null;

  for (const block of unit.data) {
    const base = physical(cpu.regs.DS, block.addr);
    block.bytes.forEach((b, i) => {
      cpu.memory[(base + i) % MEMORY_SIZE] = b & 0xff;
    });
  }
}

export function readString(cpu: CpuState, seg: number, offset: number, max = 4096): string {
  let out = "";
  let off = offset;
  for (let i = 0; i < max; i++) {
    const ch = read8(cpu, physical(seg, off), "string read");
    if (ch === 0x24) break; // '$' terminator for INT 21h / AH=09h
    out += String.fromCharCode(ch);
    off = (off + 1) & 0xffff;
  }
  return out;
}

export function memoryWindow(cpu: CpuState, seg: number, startOffset: number, length: number): { offset: number; bytes: number[] }[] {
  const rows: { offset: number; bytes: number[] }[] = [];
  for (let i = 0; i < length; i += 16) {
    const bytes: number[] = [];
    for (let j = 0; j < 16 && i + j < length; j++) {
      bytes.push(cpu.memory[physical(seg, startOffset + i + j)]);
    }
    rows.push({ offset: startOffset + i, bytes });
  }
  return rows;
}

export function newBusEvent(kind: BusEvent["kind"], address: number, value: number, size: 1 | 2, note: string): BusEvent {
  return { kind, address, value, size, note };
}
