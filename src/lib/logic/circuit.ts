/**
 * BYTEFORGE — circuit model (Module 02, part 2).
 *
 * A circuit is a set of nodes (input switches, gates, one output) plus
 * directed wires. Evaluation is topological: combinational cycles and
 * unconnected / mis-pinned inputs are reported as validation errors
 * instead of producing a silent wrong answer.
 */

import { arity, evalGate, type GateType } from "./gates";

export type Bit = 0 | 1;

export type InputNode = { id: string; kind: "input"; label: string; value: Bit; x: number; y: number };
export type GateNode = { id: string; kind: "gate"; gate: GateType; x: number; y: number };
export type OutputNode = { id: string; kind: "output"; x: number; y: number };
export type Node = InputNode | GateNode | OutputNode;

export type Wire = {
  id: string;
  from: string; // source node id (input or gate)
  to: string; // destination node id (gate or output)
  pin: number; // destination pin index, 0-based
};

export type Circuit = { nodes: Node[]; wires: Wire[] };

export type EvalResult = {
  values: Record<string, Bit>;
  errors: string[];
  order: string[]; // evaluation order actually used
  output: Bit | null;
};

export function emptyCircuit(): Circuit {
  return { nodes: [], wires: [] };
}

export function makeInput(label: string, x: number, y: number, counter: number): InputNode {
  return { id: `in${counter}`, kind: "input", label, value: 0, x, y };
}

export function makeGate(gate: GateType, x: number, y: number, counter: number): GateNode {
  return { id: `g${counter}`, kind: "gate", gate, x, y };
}

function incoming(c: Circuit, nodeId: string): Wire[] {
  return c.wires.filter((w) => w.to === nodeId);
}

/**
 * Validates structure. Returns a list of human-readable problems
 * (empty array = circuit is structurally sound).
 */
export function validateCircuit(c: Circuit): string[] {
  const errors: string[] = [];
  const ids = new Set(c.nodes.map((n) => n.id));
  const outputs = c.nodes.filter((n) => n.kind === "output");
  if (outputs.length === 0) errors.push("The circuit has no output node.");

  for (const w of c.wires) {
    if (!ids.has(w.from)) errors.push(`Wire references a missing source node "${w.from}".`);
    if (!ids.has(w.to)) errors.push(`Wire references a missing destination node "${w.to}".`);
    const dest = c.nodes.find((n) => n.id === w.to);
    if (dest && dest.kind === "input") errors.push(`Cannot wire into input switch "${dest.label}".`);
    if (dest && dest.kind === "gate" && w.pin >= arity(dest.gate)) {
      errors.push(`Pin ${w.pin + 1} does not exist on a ${dest.gate} gate (it has ${arity(dest.gate)}).`);
    }
  }

  for (const node of c.nodes) {
    if (node.kind === "gate") {
      const ins = incoming(c, node.id);
      const need = arity(node.gate);
      if (ins.length > need) errors.push(`${node.id} (${node.gate}) has ${ins.length} inputs but only ${need} pins.`);
      if (new Set(ins.map((i) => i.pin)).size !== ins.length) errors.push(`${node.id} (${node.gate}) has two wires on the same pin.`);
      if (ins.length < need) errors.push(`${node.id} (${node.gate}) input ${ins.length + 1} is not connected.`);
    }
    if (node.kind === "input" && !c.wires.some((w) => w.from === node.id)) {
      errors.push(`Input switch "${node.label}" is not connected to anything.`);
    }
  }
  return errors;
}

/** Evaluates the circuit combinationally, detecting cycles. */
export function evaluateCircuit(c: Circuit): EvalResult {
  const errors = validateCircuit(c);
  const values: Record<string, Bit> = {};
  const order: string[] = [];

  const byId = new Map(c.nodes.map((n) => [n.id, n]));
  const state: Record<string, 0 | 1 | 2> = {}; // 0 = unvisited, 1 = in progress, 2 = done

  const visit = (id: string, path: string[]): Bit | null => {
    if (state[id] === 2) return values[id];
    if (state[id] === 1) {
      errors.push(`Combinational loop detected: ${[...path, id].join(" → ")}`);
      state[id] = 2;
      values[id] = 0;
      return 0;
    }
    const node = byId.get(id);
    if (!node) return null;
    state[id] = 1;

    let result: Bit = 0;
    if (node.kind === "input") {
      result = node.value;
    } else if (node.kind === "gate") {
      const pins: (Bit | null)[] = new Array(arity(node.gate)).fill(null);
      for (const w of incoming(c, node.id)) {
        const src = visit(w.from, [...path, id]);
        if (src == null) {
          errors.push(`Wire into ${node.id} pin ${w.pin + 1} has no source.`);
          pins[w.pin] = 0;
        } else {
          pins[w.pin] = src;
        }
      }
      const need = arity(node.gate);
      const filled = pins.slice(0, need);
      if (filled.some((p) => p == null)) {
        errors.push(`${node.id} (${node.gate}) has an unconnected input; treating it as 0.`);
        result = evalGate(node.gate, filled.map((p) => (p ?? 0) as Bit));
      } else {
        result = evalGate(node.gate, filled as Bit[]);
      }
    } else {
      const src = incoming(c, node.id)[0];
      if (!src) {
        errors.push("The output node is not connected.");
        result = 0;
      } else {
        const v = visit(src.from, [...path, id]);
        result = v ?? 0;
      }
    }
    state[id] = 2;
    values[id] = result;
    order.push(id);
    return result;
  };

  for (const n of c.nodes) visit(n.id, []);

  const out = c.nodes.find((n) => n.kind === "output");
  return {
    values,
    errors: [...new Set(errors)],
    order,
    output: out ? (values[out.id] ?? null) : null,
  };
}

/**
 * Builds the complete truth table for the circuit's input switches.
 * Input nodes are used in declaration order; more than 5 inputs (32 rows)
 * is refused to keep the table readable.
 */
export function circuitTruthTable(c: Circuit): { rows: { inputs: Bit[]; output: Bit }[]; inputs: string[]; errors: string[] } {
  const inputs = c.nodes.filter((n) => n.kind === "input");
  const errors: string[] = [];
  if (inputs.length > 5) {
    return { rows: [], inputs: inputs.map((i) => i.label), errors: ["Truth table generation is limited to 5 input switches (32 rows)."] };
  }
  const rows: { inputs: Bit[]; output: Bit }[] = [];
  const structural = validateCircuit(c);
  if (structural.length) return { rows: [], inputs: inputs.map((i) => i.label), errors: structural };

  for (let i = 0; i < 1 << inputs.length; i++) {
    const combo: Bit[] = inputs.map((_, idx) => (((i >> (inputs.length - 1 - idx)) & 1) as Bit));
    const trial: Circuit = {
      nodes: c.nodes.map((n) => (n.kind === "input" ? { ...n, value: combo[inputs.findIndex((x) => x.id === n.id)] } : n)),
      wires: c.wires,
    };
    const res = evaluateCircuit(trial);
    rows.push({ inputs: combo, output: (res.output ?? 0) as Bit });
    if (res.errors.length) errors.push(...res.errors);
  }
  return { rows, inputs: inputs.map((i) => i.label), errors: [...new Set(errors)] };
}

/** Convenience: evaluate with specific input values (used by tests). */
export function evaluateWith(c: Circuit, inputValues: Record<string, Bit>): EvalResult {
  const nodes = c.nodes.map((n) => (n.kind === "input" && inputValues[n.id] !== undefined ? { ...n, value: inputValues[n.id] } : n));
  return evaluateCircuit({ nodes, wires: c.wires });
}

/** Serialises a circuit for localStorage / JSON export. */
export function serializeCircuit(c: Circuit): string {
  return JSON.stringify({ app: "byteforge-circuit", version: 1, circuit: c }, null, 2);
}

export function deserializeCircuit(json: string): { ok: true; circuit: Circuit } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(json);
    if (parsed?.app !== "byteforge-circuit" || !parsed.circuit?.nodes || !parsed.circuit?.wires) {
      return { ok: false, error: "Not a BYTEFORGE circuit file." };
    }
    return { ok: true, circuit: parsed.circuit as Circuit };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Invalid JSON." };
  }
}
