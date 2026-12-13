import { describe, expect, it } from "vitest";
import { GATE_TYPES, arity, evalGate, gateExpression, truthTable, type GateType } from "@/lib/logic/gates";
import {
  circuitTruthTable,
  deserializeCircuit,
  evaluateCircuit,
  evaluateWith,
  makeGate,
  makeInput,
  serializeCircuit,
  validateCircuit,
  type Circuit,
} from "@/lib/logic/circuit";

const REFERENCE: Record<GateType, number[]> = {
  // truth tables listed with inputs [A,B] as 00,01,10,11
  AND: [0, 0, 0, 1],
  OR: [0, 1, 1, 1],
  NAND: [1, 1, 1, 0],
  NOR: [1, 0, 0, 0],
  XOR: [0, 1, 1, 0],
  XNOR: [1, 0, 0, 1],
  NOT: [1, 0], // input 0 → 1, input 1 → 0
};

describe("gate evaluation", () => {
  it("matches the reference truth table for every gate", () => {
    for (const type of GATE_TYPES) {
      const table = truthTable(type);
      expect(table.map((r) => r.output), `${type} truth table`).toEqual(REFERENCE[type]);
    }
  });

  it("exhausts every input combination", () => {
    for (const type of GATE_TYPES) {
      const table = truthTable(type);
      expect(table).toHaveLength(1 << arity(type));
      const seen = new Set(table.map((r) => r.inputs.join("")));
      expect(seen.size).toBe(table.length);
    }
  });

  it("reports correct arity", () => {
    expect(arity("NOT")).toBe(1);
    for (const t of GATE_TYPES) if (t !== "NOT") expect(arity(t)).toBe(2);
  });

  it("renders readable expressions", () => {
    expect(gateExpression("XOR")).toBe("A ⊕ B");
    expect(gateExpression("NOT")).toBe("A'");
  });
});

function buildOrOfAnd(): Circuit {
  const nodes = [
    makeInput("A", 20, 40, 1),
    makeInput("B", 20, 120, 2),
    makeInput("C", 20, 200, 3),
    makeGate("AND", 180, 80, 1),
    makeGate("OR", 320, 140, 2),
    { id: "out", kind: "output" as const, x: 460, y: 140 },
  ];
  const wires = [
    { id: "w1", from: "in1", to: "g1", pin: 0 },
    { id: "w2", from: "in2", to: "g1", pin: 1 },
    { id: "w3", from: "g1", to: "g2", pin: 0 },
    { id: "w4", from: "in3", to: "g2", pin: 1 },
    { id: "w5", from: "g2", to: "out", pin: 0 },
  ];
  return { nodes, wires };
}

describe("circuit evaluation", () => {
  it("evaluates (A AND B) OR C correctly for all 8 combinations", () => {
    const c = buildOrOfAnd();
    for (let i = 0; i < 8; i++) {
      const a = ((i >> 2) & 1) as 0 | 1;
      const b = ((i >> 1) & 1) as 0 | 1;
      const d = (i & 1) as 0 | 1;
      const res = evaluateWith(c, { in1: a, in2: b, in3: d });
      expect(res.errors, `combo ${a}${b}${d}`).toEqual([]);
      expect(res.output).toBe((a & b) | d);
    }
  });

  it("generates the automatic truth table", () => {
    const c = buildOrOfAnd();
    const t = circuitTruthTable(c);
    expect(t.errors).toEqual([]);
    expect(t.rows).toHaveLength(8);
    expect(t.inputs).toEqual(["A", "B", "C"]);
    // rows in binary order ABC = 000 … 111 → (A·B)+C
    expect(t.rows.map((r) => r.output)).toEqual([0, 1, 0, 1, 0, 1, 1, 1]);
  });

  it("validates structure and reports unconnected pins", () => {
    const c = buildOrOfAnd();
    c.wires = c.wires.filter((w) => w.id !== "w2");
    const errs = validateCircuit(c);
    expect(errs.some((e) => e.includes("g1") && e.includes("not connected"))).toBe(true);
  });

  it("rejects wires into input switches", () => {
    const c = buildOrOfAnd();
    c.wires.push({ id: "w6", from: "g2", to: "in1", pin: 0 });
    expect(validateCircuit(c).some((e) => e.includes("input switch"))).toBe(true);
  });

  it("rejects over-connected gates", () => {
    const c = buildOrOfAnd();
    c.wires.push({ id: "w6", from: "in1", to: "g1", pin: 0 });
    expect(validateCircuit(c).some((e) => e.includes("same pin") || e.includes("only 2"))).toBe(true);
  });

  it("detects combinational loops", () => {
    const c = buildOrOfAnd();
    c.wires = c.wires.filter((w) => w.id !== "w3");
    c.wires.push({ id: "loop", from: "g2", to: "g2", pin: 0 });
    const res = evaluateCircuit(c);
    expect(res.errors.some((e) => /loop/i.test(e))).toBe(true);
  });

  it("propagates input changes to the output", () => {
    const c = buildOrOfAnd();
    const off = evaluateWith(c, { in1: 0, in2: 0, in3: 0 });
    const on = evaluateWith(c, { in1: 0, in2: 0, in3: 1 });
    expect(off.output).toBe(0);
    expect(on.output).toBe(1);
    expect(on.order).toContain("out");
  });

  it("round-trips through serialisation", () => {
    const c = buildOrOfAnd();
    const back = deserializeCircuit(serializeCircuit(c));
    expect(back.ok).toBe(true);
    if (back.ok) expect(back.circuit.nodes).toHaveLength(6);
    expect(deserializeCircuit("{}").ok).toBe(false);
  });
});
