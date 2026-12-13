/**
 * BYTEFORGE — combinational logic engine (Module 02, part 1).
 * Gate evaluation, arity metadata and complete truth-table generation.
 */

export type GateType = "AND" | "OR" | "NOT" | "NAND" | "NOR" | "XOR" | "XNOR";

export const GATE_TYPES: GateType[] = ["AND", "OR", "NOT", "NAND", "NOR", "XOR", "XNOR"];

export const GATE_DESCRIPTION: Record<GateType, string> = {
  AND: "1 only when every input is 1",
  OR: "1 when at least one input is 1",
  NOT: "inverts a single input",
  NAND: "NOT of AND — the universal gate",
  NOR: "NOT of OR",
  XOR: "1 when the inputs differ",
  XNOR: "1 when the inputs are equal",
};

export function arity(type: GateType): number {
  return type === "NOT" ? 1 : 2;
}

export type Bit = 0 | 1;

/** Evaluates a gate for a given input list (extra inputs are ignored). */
export function evalGate(type: GateType, inputs: number[]): Bit {
  const a = (inputs[0] ?? 0) as Bit;
  const b = (inputs[1] ?? 0) as Bit;
  switch (type) {
    case "AND":
      return (a & b) as Bit;
    case "OR":
      return (a | b) as Bit;
    case "NOT":
      return (a ^ 1) as Bit;
    case "NAND":
      return (a & b) ^ 1 ? 1 : 0;
    case "NOR":
      return (a | b) ^ 1 ? 1 : 0;
    case "XOR":
      return (a ^ b) as Bit;
    case "XNOR":
      return (a ^ b) ^ 1 ? 1 : 0;
  }
}

export type TruthRow = { inputs: Bit[]; output: Bit };

/** Every input combination in binary counting order (MSB first). */
export function truthTable(type: GateType): TruthRow[] {
  const n = arity(type);
  const rows: TruthRow[] = [];
  for (let i = 0; i < 1 << n; i++) {
    const inputs: Bit[] = [];
    for (let bit = n - 1; bit >= 0; bit--) inputs.push((((i >> bit) & 1) as Bit));
    rows.push({ inputs, output: evalGate(type, inputs) });
  }
  return rows;
}

/** Human readable boolean expression for a gate. */
export function gateExpression(type: GateType, names: [string, string] = ["A", "B"]): string {
  const [a, b] = names;
  switch (type) {
    case "AND":
      return `${a} · ${b}`;
    case "OR":
      return `${a} + ${b}`;
    case "NOT":
      return `${a}'`;
    case "NAND":
      return `(${a} · ${b})'`;
    case "NOR":
      return `(${a} + ${b})'`;
    case "XOR":
      return `${a} ⊕ ${b}`;
    case "XNOR":
      return `(${a} ⊕ ${b})'`;
  }
}

/** ASCII rendering of a gate symbol for terminals / text export. */
export function gateAscii(type: GateType): string {
  switch (type) {
    case "AND":
      return "[ & ]";
    case "OR":
      return "[ ≥1 ]";
    case "NOT":
      return "[ o ]";
    case "NAND":
      return "[ & ]o";
    case "NOR":
      return "[ ≥1 ]o";
    case "XOR":
      return "[ =1 ]";
    case "XNOR":
      return "[ =1 ]o";
  }
}
