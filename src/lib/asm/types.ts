/** BYTEFORGE — 8086 assembly: shared types. */

export type AsmError = { line: number; message: string };

export type RegSize = 1 | 2;

export type RegOperand = { type: "reg"; name: string; size: RegSize };
export type ImmOperand = { type: "imm"; text: string; value: number | null; label: string | null };
export type MemOperand = {
  type: "mem";
  size: RegSize;
  seg: string | null; // explicit segment override, e.g. es:
  base: string | null; // bx | bp
  index: string | null; // si | di
  dispText: string;
  disp: number | null; // resolved displacement (may include label)
  label: string | null;
  raw: string;
};

export type Operand = RegOperand | ImmOperand | MemOperand;

export type Insn = {
  line: number; // 1-based source line for error reporting / highlighting
  addr: number; // offset within the code segment
  mnemonic: string;
  operands: Operand[];
  size: number; // bytes consumed (educational approximation)
  text: string; // original source text (trimmed)
};

export type DataDef = {
  line: number;
  addr: number;
  kind: "db" | "dw" | "dd";
  bytes: number[];
  text: string;
};

export type Unit = {
  instructions: Insn[];
  data: DataDef[];
  labels: Record<string, number>;
  errors: AsmError[];
  startAddr: number;
};

export type Flags = {
  CF: 0 | 1;
  ZF: 0 | 1;
  SF: 0 | 1;
  OF: 0 | 1;
  PF: 0 | 1;
  AF: 0 | 1;
  IF: 0 | 1;
  DF: 0 | 1;
};

export type BusEvent = {
  kind: "read" | "write";
  address: number; // physical
  value: number;
  size: 1 | 2;
  note: string;
};

export type CpuState = {
  /** 16-bit general + segment registers */
  regs: Record<string, number>;
  ip: number; // offset within CS
  flags: Flags;
  memory: Uint8Array; // 1 MiB, physical addressing
  halted: boolean;
  waiting: boolean; // waiting for INT 21h input (not used yet, reserved)
  output: string;
  steps: number;
  error: string | null;
  currentLine: number | null;
  bus: BusEvent | null;
  history: { line: number; text: string; pc: number }[];
  exitCode: number | null;
};

export const GENERAL_REGS = ["AX", "BX", "CX", "DX", "SP", "BP", "SI", "DI"] as const;
export const SEG_REGS = ["CS", "DS", "SS", "ES"] as const;
export const BYTE_REGS = ["AH", "AL", "BH", "BL", "CH", "CL", "DH", "DL"] as const;

export const DEFAULT_CS = 0x1000; // segment base used by the educational model
export const DEFAULT_IP = 0x0100; // .COM-style start offset
export const STACK_TOP = 0xfffe;
