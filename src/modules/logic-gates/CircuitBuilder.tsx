"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Trash2, Save, Upload, Download, X, Plus, MousePointerClick } from "lucide-react";
import { Banner, EmptyState, Panel } from "@/components/ui";
import { GATE_TYPES, type GateType } from "@/lib/logic/gates";
import {
  circuitTruthTable,
  deserializeCircuit,
  evaluateCircuit,
  makeGate,
  makeInput,
  serializeCircuit,
  validateCircuit,
  type Circuit,
  type Node,
} from "@/lib/logic/circuit";
import { deleteRecord, logActivity, readCollection, saveRecord, type SavedRecord } from "@/lib/prefs";

const W = { input: 100, gate: 124, output: 104 };
const H = { input: 46, gate: 66, output: 54 };

function pinPos(node: Node, kind: "in" | "out", pin = 0): { x: number; y: number } {
  if (node.kind === "input") return { x: node.x + W.input, y: node.y + H.input / 2 };
  if (node.kind === "output") return { x: node.x, y: node.y + H.output / 2 };
  if (kind === "out") return { x: node.x + W.gate, y: node.y + H.gate / 2 };
  const step = H.gate / 3;
  return { x: node.x, y: node.y + step * (pin + 1) };
}

function nextCounter(c: Circuit): number {
  let max = 0;
  for (const n of c.nodes) {
    const m = /(\d+)$/.exec(n.id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max + 1;
}

export function CircuitBuilder({ log }: { log: (label: string, detail: string) => void }) {
  const [circuit, setCircuit] = useState<Circuit>({
    nodes: [
      makeInput("A", 30, 40, 1),
      makeInput("B", 30, 170, 2),
      makeGate("AND", 210, 100, 1),
      makeGate("OR", 390, 170, 2),
      { id: "out", kind: "output", x: 570, y: 190 },
    ],
    wires: [
      { id: "w1", from: "in1", to: "g1", pin: 0 },
      { id: "w2", from: "in2", to: "g1", pin: 1 },
      { id: "w3", from: "g1", to: "g2", pin: 0 },
      { id: "w4", from: "in2", to: "g2", pin: 1 },
      { id: "w5", from: "g2", to: "out", pin: 0 },
    ],
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [name, setName] = useState("My circuit");
  const [saved, setSaved] = useState<SavedRecord[]>([]);
  const [dragPayload, setDragPayload] = useState<string | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: string; dx: number; dy: number } | null>(null);

  useEffect(() => setSaved(readCollection("circuits")), []);

  const evalResult = useMemo(() => evaluateCircuit(circuit), [circuit]);
  const structural = useMemo(() => validateCircuit(circuit), [circuit]);
  const truth = useMemo(() => circuitTruthTable(circuit), [circuit]);

  const addNode = useCallback(
    (payload: { kind: "input" } | { kind: "gate"; gate: GateType } | { kind: "output" }, x?: number, y?: number) => {
      setCircuit((c) => {
        const counter = nextCounter(c);
        const px = x ?? 60 + ((counter * 70) % 520);
        const py = y ?? 40 + ((counter * 58) % 320);
        if (payload.kind === "input") return { ...c, nodes: [...c.nodes, makeInput(`I${counter}`, px, py, counter)] };
        if (payload.kind === "output") {
          if (c.nodes.some((n) => n.kind === "output")) return c;
          return { ...c, nodes: [...c.nodes, { id: "out", kind: "output", x: px, y: py }] };
        }
        return { ...c, nodes: [...c.nodes, makeGate(payload.gate, px, py, counter)] };
      });
      setMessage(null);
      log("Circuit", `Added ${payload.kind === "gate" ? payload.gate + " gate" : payload.kind}`);
    },
    [log]
  );

  const removeNode = useCallback((id: string) => {
    setCircuit((c) => ({
      nodes: c.nodes.filter((n) => n.id !== id),
      wires: c.wires.filter((w) => w.from !== id && w.to !== id),
    }));
    setSelected(null);
    setPending(null);
  }, []);

  const clickPin = (node: Node, kind: "in" | "out", pin: number) => {
    if (kind === "out") {
      setPending(node.id);
      setMessage(`Connecting from ${node.id} — now click an input pin.`);
      return;
    }
    if (!pending) {
      setMessage("Select an output pin first (click the pin on the right side of a node).");
      return;
    }
    if (pending === node.id) {
      setMessage("A node cannot feed itself.");
      return;
    }
    setCircuit((c) => {
      const without = c.wires.filter((w) => !(w.to === node.id && w.pin === pin));
      const id = `w${Date.now().toString(36)}`;
      return { ...c, wires: [...without, { id, from: pending, to: node.id, pin }] };
    });
    setPending(null);
    setMessage(null);
    log("Circuit", `Wired ${pending} → ${node.id} pin ${pin + 1}`);
  };

  const removeWire = (id: string) => setCircuit((c) => ({ ...c, wires: c.wires.filter((w) => w.id !== id) }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "Escape") {
        setPending(null);
        setMessage(null);
      }
      if ((e.key === "Delete" || e.key === "Backspace") && selected) {
        e.preventDefault();
        removeNode(selected);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, removeNode]);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const raw = e.dataTransfer.getData("text/plain") || dragPayload;
    if (!raw) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    const x = rect ? Math.max(4, Math.min(e.clientX - rect.left - 60, rect.width - 130)) : undefined;
    const y = rect ? Math.max(4, Math.min(e.clientY - rect.top - 30, 380)) : undefined;
    try {
      const payload = JSON.parse(raw) as { kind: "input" } | { kind: "gate"; gate: GateType } | { kind: "output" };
      addNode(payload, x, y);
    } catch {
      /* ignore malformed drag payloads */
    }
    setDragPayload(null);
  };

  const toggleInput = (id: string) => {
    setCircuit((c) => ({ ...c, nodes: c.nodes.map((n) => (n.id === id && n.kind === "input" ? { ...n, value: n.value === 1 ? 0 : 1 } : n)) }));
  };

  const doSave = () => {
    setSaved(saveRecord("circuits", name.trim() || "Untitled circuit", circuit));
    log("Circuit", `Saved "${name}"`);
    setMessage(`Saved "${name}" to this browser.`);
  };

  const doExport = () => {
    const blob = new Blob([serializeCircuit(circuit)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(name || "circuit").replace(/[^\w-]+/g, "-").toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const wireColor = (from: string) => {
    const v = evalResult.values[from];
    return v === 1 ? "var(--accent-2)" : "var(--line-strong)";
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[240px_minmax(0,1fr)_260px]">
      {/* palette */}
      <div className="grid content-start gap-4">
        <Panel title="Palette" description="Drag a part onto the canvas, or click to drop it in the next free slot.">
          <div className="grid grid-cols-2 gap-2">
            <PaletteBtn
              label="Switch"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", JSON.stringify({ kind: "input" }));
                setDragPayload(JSON.stringify({ kind: "input" }));
              }}
              onClick={() => addNode({ kind: "input" })}
            />
            {GATE_TYPES.map((g) => (
              <PaletteBtn
                key={g}
                label={g}
                draggable
                onDragStart={(e) => {
                  const p = JSON.stringify({ kind: "gate", gate: g });
                  e.dataTransfer.setData("text/plain", p);
                  setDragPayload(p);
                }}
                onClick={() => addNode({ kind: "gate", gate: g })}
              />
            ))}
            <PaletteBtn
              label="Output"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", JSON.stringify({ kind: "output" }));
                setDragPayload(JSON.stringify({ kind: "output" }));
              }}
              onClick={() => addNode({ kind: "output" })}
            />
          </div>
          <div className="mt-3 grid gap-2">
            <button type="button" className="btn btn-sm" onClick={() => setPending(null)}>
              <X size={13} /> cancel wire
            </button>
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={() => setCircuit((c) => ({ ...c, wires: [] }))}
              disabled={circuit.wires.length === 0}
            >
              <Trash2 size={13} /> clear wires
            </button>
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={() => setCircuit({ nodes: [], wires: [] })}
            >
              <Trash2 size={13} /> clear circuit
            </button>
          </div>
          <p className="mt-3 text-[0.72rem] leading-relaxed text-[var(--text-faint)]">
            Click a right-side pin then a left-side pin to wire. <span className="mono">Del</span> removes the selected node,{" "}
            <span className="mono">Esc</span> cancels wiring.
          </p>
        </Panel>

        <Panel title="Save & transfer" description="Circuits live in this browser's localStorage — no account needed." flat>
          <div className="grid gap-2">
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} aria-label="Circuit name" />
            <div className="flex gap-2">
              <button type="button" className="btn btn-sm flex-1" onClick={doSave}>
                <Save size={13} /> save
              </button>
              <button type="button" className="btn btn-sm flex-1" onClick={doExport}>
                <Download size={13} /> export
              </button>
            </div>
          </div>
          <div className="mt-3 grid gap-1.5">
            {saved.length === 0 ? (
              <p className="text-[0.72rem] text-[var(--text-faint)]">No saved circuits yet.</p>
            ) : (
              saved.map((s) => (
                <div key={s.id} className="flex items-center gap-2 rounded-md border border-[var(--line)] px-2 py-1.5">
                  <button
                    type="button"
                    className="min-w-0 flex-1 truncate text-left text-xs font-semibold text-[var(--text-dim)] hover:text-[var(--accent)]"
                    onClick={() => {
                      const d = deserializeCircuit(JSON.stringify({ app: "byteforge-circuit", version: 1, circuit: s.payload }));
                      if (d.ok) {
                        setCircuit(d.circuit);
                        setName(s.name);
                        setMessage(`Loaded "${s.name}".`);
                      }
                    }}
                  >
                    <Upload size={11} className="mr-1 inline" />
                    {s.name}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${s.name}`}
                    className="text-[var(--text-faint)] hover:text-[var(--danger)]"
                    onClick={() => setSaved(deleteRecord("circuits", s.id))}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))
            )}
          </div>
        </Panel>
      </div>

      {/* canvas */}
      <div className="grid gap-3">
        <Panel
          title="Canvas"
          description={pending ? "Wiring: click the destination input pin." : "Drag parts, wire pins, flip switches — outputs recompute immediately."}
          actions={
            <span className="chip">
              <MousePointerClick size={12} /> {circuit.nodes.length} nodes · {circuit.wires.length} wires
            </span>
          }
        >
          {message && (
            <div className="mb-3">
              <Banner tone="info">{message}</Banner>
            </div>
          )}
          <div
            ref={canvasRef}
            className="relative h-[440px] w-full overflow-hidden rounded-lg border border-[var(--line)]"
            style={{
              backgroundImage: "radial-gradient(circle at 1px 1px, var(--grid) 1px, transparent 0)",
              backgroundSize: "22px 22px",
              backgroundColor: "color-mix(in srgb, var(--bg) 55%, transparent)",
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={onDrop}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setSelected(null);
                setPending(null);
              }
            }}
          >
            <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
              {circuit.wires.map((w) => {
                const from = circuit.nodes.find((n) => n.id === w.from);
                const to = circuit.nodes.find((n) => n.id === w.to);
                if (!from || !to) return null;
                const p1 = pinPos(from, "out");
                const p2 = pinPos(to, "in", w.pin);
                const dx = Math.max(40, Math.abs(p2.x - p1.x) / 2);
                const d = `M ${p1.x} ${p1.y} C ${p1.x + dx} ${p1.y}, ${p2.x - dx} ${p2.y}, ${p2.x} ${p2.y}`;
                const live = evalResult.values[w.from] === 1;
                return (
                  <g key={w.id}>
                    <path d={d} fill="none" stroke="transparent" strokeWidth={12} className="pointer-events-auto cursor-pointer" onClick={() => removeWire(w.id)} />
                    <path
                      d={d}
                      fill="none"
                      stroke={wireColor(w.from)}
                      strokeWidth={2.4}
                      className={live ? "wire-live" : ""}
                      style={{ pointerEvents: "none" }}
                    />
                  </g>
                );
              })}
            </svg>

            {circuit.nodes.map((node) => {
              const w = node.kind === "gate" ? W.gate : node.kind === "input" ? W.input : W.output;
              const h = node.kind === "gate" ? H.gate : node.kind === "input" ? H.input : H.output;
              const isSel = selected === node.id;
              const value = evalResult.values[node.id];
              const label = node.kind === "input" ? node.label : node.kind === "gate" ? node.gate : "OUT";
              return (
                <div
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${label} node`}
                  onPointerDown={(e) => {
                    const target = e.target as HTMLElement;
                    if (target.dataset.pin) return;
                    const rect = canvasRef.current?.getBoundingClientRect();
                    if (!rect) return;
                    dragRef.current = { id: node.id, dx: e.clientX - rect.left - node.x, dy: e.clientY - rect.top - node.y };
                    setSelected(node.id);
                    target.setPointerCapture(e.pointerId);
                  }}
                  onPointerMove={(e) => {
                    const d = dragRef.current;
                    const rect = canvasRef.current?.getBoundingClientRect();
                    if (!d || !rect || d.id !== node.id) return;
                    const nx = Math.max(2, Math.min(e.clientX - rect.left - d.dx, rect.width - w - 2));
                    const ny = Math.max(2, Math.min(e.clientY - rect.top - d.dy, rect.height - h - 2));
                    setCircuit((c) => ({ ...c, nodes: c.nodes.map((n) => (n.id === d.id ? { ...n, x: nx, y: ny } : n)) }));
                  }}
                  onPointerUp={() => (dragRef.current = null)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      if (node.kind === "input") toggleInput(node.id);
                      else setSelected(node.id);
                    }
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (node.kind === "input" && !(e.target as HTMLElement).dataset.pin) toggleInput(node.id);
                    setSelected(node.id);
                  }}
                  className="absolute cursor-grab select-none rounded-lg border px-2 py-1.5 text-center backdrop-blur transition"
                  style={{
                    left: node.x,
                    top: node.y,
                    width: w,
                    minHeight: h,
                    borderColor: isSel ? "var(--accent)" : node.kind === "output" ? "color-mix(in srgb,var(--accent-2) 55%,transparent)" : "var(--line-strong)",
                    background: node.kind === "input" && node.value === 1 ? "var(--accent-2-soft)" : "var(--panel-solid)",
                    boxShadow: isSel ? "0 0 0 3px var(--accent-soft)" : "var(--shadow)",
                  }}
                >
                  <div className="mono text-[0.72rem] font-black tracking-wide" style={{ color: value === 1 ? "var(--accent)" : "var(--text-dim)" }}>
                    {label}
                  </div>
                  {node.kind === "input" && <div className="mono text-[0.62rem] text-[var(--text-faint)]">click = {node.value === 1 ? 0 : 1}</div>}
                  {node.kind === "output" && (
                    <div className="mono text-lg font-black" style={{ color: value === 1 ? "var(--accent-2)" : "var(--text-faint)" }}>
                      {value ?? "—"}
                    </div>
                  )}

                  {/* pins */}
                  {node.kind !== "output" && (
                    <button
                      type="button"
                      data-pin="out"
                      aria-label={`Output pin of ${label}`}
                      title="Output pin"
                      onClick={(e) => {
                        e.stopPropagation();
                        clickPin(node, "out", 0);
                      }}
                      className="absolute rounded-full border-2"
                      style={{
                        right: -7,
                        top: "calc(50% - 7px)",
                        width: 14,
                        height: 14,
                        background: evalResult.values[node.id] === 1 ? "var(--accent-2)" : "var(--panel-solid)",
                        borderColor: pending === node.id ? "var(--amber)" : "var(--accent)",
                        cursor: "pointer",
                      }}
                    />
                  )}
                  {(node.kind === "gate" || node.kind === "output") &&
                    Array.from({ length: node.kind === "gate" && node.gate === "NOT" ? 1 : node.kind === "gate" ? 2 : 1 }).map((_, i) => (
                      <button
                        key={i}
                        type="button"
                        data-pin="in"
                        aria-label={`Input pin ${i + 1} of ${label}`}
                        title={`Input pin ${i + 1}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          clickPin(node, "in", i);
                        }}
                        className="absolute rounded-full border-2"
                        style={{
                          left: -7,
                          top: node.kind === "gate" ? `calc(${((i + 1) * 100) / 3}% - 7px)` : "calc(50% - 7px)",
                          width: 14,
                          height: 14,
                          background: "var(--panel-solid)",
                          borderColor: "var(--accent)",
                          cursor: "pointer",
                        }}
                      />
                    ))}
                </div>
              );
            })}
          </div>
          {structural.length > 0 && (
            <div className="mt-3 grid gap-1.5">
              {structural.map((e, i) => (
                <Banner key={i} tone="warn">
                  {e}
                </Banner>
              ))}
            </div>
          )}
          {structural.length === 0 && (
            <div className="mt-3">
              <Banner tone="ok">Circuit is structurally valid — output = {evalResult.output ?? "—"}</Banner>
            </div>
          )}
        </Panel>
      </div>

      {/* output + truth table */}
      <div className="grid content-start gap-4">
        <Panel title="Live evaluation" description="Topological evaluation order and current node states." flat>
          {circuit.nodes.length === 0 ? (
            <EmptyState title="Empty circuit" body="Drag a switch, a gate and an output onto the canvas to begin." />
          ) : (
            <div className="grid gap-2">
              <div className="panel-flat flex items-center justify-between px-3 py-2">
                <span className="eyebrow">output</span>
                <span className="mono text-2xl font-black" style={{ color: evalResult.output === 1 ? "var(--accent-2)" : "var(--text-faint)" }}>
                  {evalResult.output ?? "—"}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {circuit.nodes.map((n) => (
                  <span key={n.id} className="chip" style={{ borderColor: evalResult.values[n.id] === 1 ? "var(--accent)" : undefined }}>
                    {n.id} = {evalResult.values[n.id] ?? "·"}
                  </span>
                ))}
              </div>
              {evalResult.errors.length > 0 && (
                <div className="grid gap-1.5">
                  {evalResult.errors.slice(0, 4).map((e, i) => (
                    <Banner key={i} tone="warn">
                      {e}
                    </Banner>
                  ))}
                </div>
              )}
            </div>
          )}
        </Panel>

        <Panel title="Automatic truth table" description={truth.errors.length ? undefined : `All ${truth.rows.length} combinations of ${truth.inputs.join(", ")}.`} flat>
          {truth.errors.length > 0 ? (
            <div className="grid gap-1.5">
              {truth.errors.slice(0, 4).map((e, i) => (
                <Banner key={i} tone="warn">
                  {e}
                </Banner>
              ))}
            </div>
          ) : (
            <div className="max-h-[320px] overflow-auto">
              <table className="table">
                <thead>
                  <tr>
                    {truth.inputs.map((n) => (
                      <th key={n}>{n}</th>
                    ))}
                    <th>OUT</th>
                  </tr>
                </thead>
                <tbody>
                  {truth.rows.map((r, i) => {
                    const live = circuit.nodes
                      .filter((n) => n.kind === "input")
                      .every((n, idx) => (n as { value: 0 | 1 }).value === r.inputs[idx]);
                    return (
                      <tr key={i} style={{ background: live ? "var(--accent-soft)" : undefined }}>
                        {r.inputs.map((v, j) => (
                          <td key={j} className={v ? "text-[var(--accent)]" : "text-[var(--text-faint)]"}>
                            {v}
                          </td>
                        ))}
                        <td className={r.output ? "font-bold text-[var(--accent-2)]" : "text-[var(--text-dim)]"}>{r.output}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

function PaletteBtn({
  label,
  onClick,
  draggable,
  onDragStart,
}: {
  label: string;
  onClick: () => void;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
}) {
  return (
    <button
      type="button"
      draggable={draggable}
      onDragStart={onDragStart}
      onClick={onClick}
      className="btn btn-sm justify-between"
      title={`Add ${label}`}
    >
      <span className="mono">{label}</span>
      <Plus size={12} className="opacity-60" />
    </button>
  );
}
