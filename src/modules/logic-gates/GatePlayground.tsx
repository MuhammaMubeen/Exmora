"use client";

import { useMemo, useState } from "react";
import { GATE_DESCRIPTION, GATE_TYPES, arity, evalGate, gateExpression, truthTable, type GateType } from "@/lib/logic/gates";
import { Bits, Panel, Seg } from "@/components/ui";

function Lamp({ on, label }: { on: 0 | 1; label: string }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <span
        aria-hidden
        className="grid h-14 w-14 place-items-center rounded-full border-2 transition-all duration-200"
        style={{
          borderColor: on ? "var(--accent-2)" : "var(--line-strong)",
          background: on ? "var(--accent-2-soft)" : "color-mix(in srgb, var(--bg) 60%, transparent)",
          boxShadow: on ? "0 0 22px color-mix(in srgb, var(--accent-2) 45%, transparent)" : "none",
        }}
      >
        <span className={`mono text-lg font-black ${on ? "text-[var(--accent-2)]" : "text-[var(--text-faint)]"}`}>{on}</span>
      </span>
      <span className="eyebrow">{label}</span>
    </div>
  );
}

export function GatePlayground({ log }: { log: (label: string, detail: string) => void }) {
  const [gate, setGate] = useState<GateType>("XOR");
  const [a, setA] = useState<0 | 1>(1);
  const [b, setB] = useState<0 | 1>(0);

  const inputs: (0 | 1)[] = arity(gate) === 1 ? [a] : [a, b];
  const out = evalGate(gate, inputs);
  const table = useMemo(() => truthTable(gate), [gate]);
  const activeKey = inputs.join("");

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
      <Panel title="Gate selector" description="Pick a gate, flip the input switches and watch the output and truth table update in the same tick.">
        <Field label="Gate">
          <Seg ariaLabel="Gate type" value={gate} onChange={setGate} options={GATE_TYPES.map((g) => ({ value: g, label: g }))} />
        </Field>
        <p className="mt-3 text-xs leading-relaxed text-[var(--text-dim)]">
          <span className="mono text-[var(--accent)]">{gateExpression(gate)}</span> — {GATE_DESCRIPTION[gate]}
        </p>

        <div className="mt-4 flex items-start justify-around gap-4">
          <div className="flex flex-col gap-3">
            {(["A", "B"] as const).map((name, i) =>
              i < arity(gate) ? (
                <button
                  key={name}
                  type="button"
                  role="switch"
                  aria-checked={inputs[i] === 1}
                  aria-label={`Input ${name}`}
                  onClick={() => {
                    if (i === 0) setA((v) => (v === 1 ? 0 : 1));
                    else setB((v) => (v === 1 ? 0 : 1));
                    log("Logic gate", `${gate} input ${name} toggled`);
                  }}
                  className="btn w-24 justify-between"
                  style={{
                    borderColor: inputs[i] ? "var(--accent)" : "var(--line-strong)",
                    color: inputs[i] ? "var(--accent)" : "var(--text-dim)",
                  }}
                >
                  {name}
                  <span className="mono font-black">{inputs[i]}</span>
                </button>
              ) : null
            )}
          </div>
          <div className="text-[var(--text-faint)]">→</div>
          <Lamp on={out} label={`${gate} out`} />
        </div>
      </Panel>

      <Panel title="Truth table" description={`Every input combination for ${gate}, evaluated by the engine. The row matching the live switches is highlighted.`} flat>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                {Array.from({ length: arity(gate) }).map((_, i) => (
                  <th key={i}>{String.fromCharCode(65 + i)}</th>
                ))}
                <th>Output</th>
                <th>Live</th>
              </tr>
            </thead>
            <tbody>
              {table.map((row) => {
                const active = row.inputs.join("") === activeKey;
                return (
                  <tr key={row.inputs.join("")} style={{ background: active ? "var(--accent-soft)" : undefined }}>
                    {row.inputs.map((v, i) => (
                      <td key={i} className={v ? "text-[var(--accent)]" : "text-[var(--text-faint)]"}>
                        {v}
                      </td>
                    ))}
                    <td className={row.output ? "font-bold text-[var(--accent-2)]" : "text-[var(--text-dim)]"}>{row.output}</td>
                    <td>{active ? "◀" : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <div className="panel-flat px-3 py-2">
            <div className="eyebrow">expression</div>
            <div className="mono mt-1 text-sm text-[var(--accent)]">{gateExpression(gate)}</div>
          </div>
          <div className="panel-flat px-3 py-2">
            <div className="eyebrow">live inputs</div>
            <div className="mt-1">
              <Bits value={inputs.reduce<number>((acc, v) => acc * 2 + v, 0)} width={inputs.length} />
            </div>
          </div>
        </div>
      </Panel>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <span className="label">{label}</span>
      {children}
    </div>
  );
}
