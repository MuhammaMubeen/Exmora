"use client";

import { useState } from "react";
import { Banner, Bits, Panel, Seg, Stat } from "@/components/ui";
import { ALU_OPS, fullAdder, fullAdderTable, fullSubtractor, halfAdder, halfSubtractor, runAlu, type AluOp, type Bit } from "@/lib/alu/circuits";
import { logActivity } from "@/lib/prefs";

function Toggle({ label, value, onChange, tone = "cyan" }: { label: string; value: Bit; onChange: (v: Bit) => void; tone?: "cyan" | "amber" }) {
  const active = value === 1;
  const color = tone === "amber" ? "var(--amber)" : "var(--accent)";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={active}
      aria-label={label}
      onClick={() => onChange((active ? 0 : 1) as Bit)}
      className="btn w-full justify-between"
      style={{ borderColor: active ? color : "var(--line-strong)", color: active ? color : "var(--text-dim)" }}
    >
      <span className="mono text-xs">{label}</span>
      <span className="mono font-black">{value}</span>
    </button>
  );
}

function GateBox({ title, expr, out, active }: { title: string; expr: string; out: Bit; active?: boolean }) {
  return (
    <div
      className="rounded-lg border px-3 py-2 text-center"
      style={{
        borderColor: active || out === 1 ? "var(--accent)" : "var(--line-strong)",
        background: out === 1 ? "var(--accent-soft)" : "var(--panel-2)",
      }}
    >
      <div className="eyebrow">{title}</div>
      <div className="mono mt-1 text-[0.8rem] text-[var(--text-dim)]">{expr}</div>
      <div className="mono mt-1 text-xl font-black" style={{ color: out === 1 ? "var(--accent)" : "var(--text-faint)" }}>
        {out}
      </div>
    </div>
  );
}

export function AluLab() {
  const [tab, setTab] = useState<"circuits" | "alu">("circuits");
  const [a, setA] = useState<Bit>(1);
  const [b, setB] = useState<Bit>(0);
  const [cin, setCin] = useState<Bit>(1);

  const [width, setWidth] = useState(4);
  const [op, setOp] = useState<AluOp>("ADD");
  const [opA, setOpA] = useState(0b0111);
  const [opB, setOpB] = useState(0b0001);
  const [carryIn, setCarryIn] = useState<Bit>(0);

  const ha = halfAdder(a, b);
  const fa = fullAdder(a, b, cin);
  const hs = halfSubtractor(a, b);
  const fs = fullSubtractor(a, b, cin);
  const alu = runAlu(opA, opB, op, width, carryIn);

  const setBit = (which: "a" | "b", idx: number) => {
    const setter = which === "a" ? setOpA : setOpB;
    const value = which === "a" ? opA : opB;
    setter(value ^ (1 << idx));
    logActivity("alu", `${which.toUpperCase()} bit ${idx} toggled`, `${ALU_OPS.find((o) => o.id === op)?.name} at ${width}-bit`);
  };

  return (
    <div className="mx-auto max-w-[1400px]">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <span className="mono rounded-md border border-[var(--line-strong)] px-2 py-0.5 text-[0.7rem] font-bold text-[var(--accent)]">03</span>
            <span className="eyebrow">Module workspace</span>
          </div>
          <h1 className="h-display mt-2 text-[clamp(1.5rem,3vw,2.1rem)]">ALU &amp; Arithmetic Circuits</h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--text-dim)]">
            Half and full adders and subtractors assembled from XOR/AND/OR terms, and a configurable ALU that reports carry, zero, sign and
            signed-overflow flags from real gate-level evaluation.
          </p>
        </div>
        <Seg
          ariaLabel="ALU workspace section"
          value={tab}
          onChange={setTab}
          options={[
            { value: "circuits", label: "Adders & subtractors" },
            { value: "alu", label: "ALU" },
          ]}
        />
      </header>

      {tab === "circuits" ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
          <Panel title="1-bit inputs" description="Drive the adder / subtractor inputs and watch each gate term update.">
            <div className="grid gap-2">
              <Toggle label="A" value={a} onChange={setA} />
              <Toggle label="B" value={b} onChange={setB} />
              <Toggle label="Carry-in / borrow-in" value={cin} onChange={setCin} tone="amber" />
            </div>
            <div className="mt-4 grid gap-2">
              <div className="panel-flat px-3 py-2">
                <div className="eyebrow">decimal</div>
                <div className="mono mt-1 text-sm">
                  {a} + {b} + {cin} = {a + b + cin} → sum {fa.sum}, carry {fa.carry}
                </div>
              </div>
            </div>
          </Panel>

          <div className="grid gap-4">
            <Panel title="Half adder" description="sum = A ⊕ B · carry = A · B — two gates, no carry-in.">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <GateBox title="XOR" expr="A ⊕ B" out={ha.xor} />
                <GateBox title="AND" expr="A · B" out={ha.and} />
                <div className="col-span-2 grid grid-cols-2 gap-2">
                  <Stat label="sum" value={ha.sum} tone="accent" />
                  <Stat label="carry" value={ha.carry} tone="amber" />
                </div>
              </div>
            </Panel>

            <Panel title="Full adder" description="Built from two half adders and one OR: sum = A⊕B⊕Cᵢₙ, carry = A·B + Cᵢₙ·(A⊕B).">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <GateBox title="HA #1" expr={`${a} ⊕ ${b}`} out={fa.ha1.sum} />
                <GateBox title="HA #1 carry" expr={`${a} · ${b}`} out={fa.ha1.carry} />
                <GateBox title="HA #2" expr={`${fa.ha1.sum} ⊕ ${cin}`} out={fa.ha2.sum} />
                <GateBox title="HA #2 carry" expr={`${fa.ha1.sum} · ${cin}`} out={fa.ha2.carry} />
                <GateBox title="OR" expr="c1 + c2" out={fa.or} />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Stat label="SUM (Σ)" value={fa.sum} tone="accent" />
                <Stat label="CARRY (Cₒᵤₜ)" value={fa.carry} tone="amber" />
                <Stat label="XOR chain" value={`${a}⊕${b}⊕${cin} = ${fa.sum}`} />
                <Stat label="OR of carries" value={`${fa.ha1.carry}+${fa.ha2.carry} = ${fa.or}`} />
              </div>
            </Panel>

            <Panel title="Subtractors" description="Half subtractor: diff = A ⊕ B, borrow = A' · B. Full subtractor chains two half subtractors with an OR of borrows.">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="panel-flat grid grid-cols-3 gap-2 p-3">
                  <Stat label="half diff" value={hs.diff} tone="accent" />
                  <Stat label="half borrow" value={hs.borrow} tone="amber" />
                  <Stat label="gate terms" value={`${hs.xor}/${hs.andNot}`} />
                </div>
                <div className="panel-flat grid grid-cols-3 gap-2 p-3">
                  <Stat label="full diff" value={fs.diff} tone="accent" />
                  <Stat label="full borrow" value={fs.borrow} tone="amber" />
                  <Stat label="OR of borrows" value={fs.or} />
                </div>
              </div>
            </Panel>

            <Panel title="Full adder truth table" description="All eight input combinations, computed by the engine." flat>
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>A</th>
                      <th>B</th>
                      <th>Cᵢₙ</th>
                      <th>Σ (sum)</th>
                      <th>Cₒᵤₜ (carry)</th>
                      <th>decimal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fullAdderTable().map((r) => {
                      const live = r.a === a && r.b === b && r.cin === cin;
                      return (
                        <tr key={`${r.a}${r.b}${r.cin}`} style={{ background: live ? "var(--accent-soft)" : undefined }}>
                          <td>{r.a}</td>
                          <td>{r.b}</td>
                          <td>{r.cin}</td>
                          <td className="font-bold text-[var(--accent)]">{r.sum}</td>
                          <td className={r.carry ? "font-bold text-[var(--amber)]" : "text-[var(--text-faint)]"}>{r.carry}</td>
                          <td className="text-[var(--text-dim)]">
                            {r.a + r.b + r.cin} → {r.carry}{r.sum}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
          <Panel title="ALU inputs" description="Toggle operand bits or use the decimal fields. The opcode selects the operation.">
            <div className="grid gap-3">
              <Field label="Operation">
                <Seg ariaLabel="ALU operation" value={op} onChange={setOp} options={ALU_OPS.map((o) => ({ value: o.id, label: o.name }))} />
              </Field>
              <Field label="Word width">
                <Seg ariaLabel="ALU width" value={String(width)} onChange={(v) => setWidth(Number(v))} options={[4, 8].map((w) => ({ value: String(w), label: `${w}-bit` }))} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={`A (dec ${opA})`}>
                  <input
                    type="number"
                    className="input mono"
                    value={opA}
                    onChange={(e) => setOpA(Math.max(0, Math.min((1 << width) - 1, Number(e.target.value) || 0)))}
                  />
                </Field>
                <Field label={`B (dec ${opB})`}>
                  <input
                    type="number"
                    className="input mono"
                    value={opB}
                    onChange={(e) => setOpB(Math.max(0, Math.min((1 << width) - 1, Number(e.target.value) || 0)))}
                  />
                </Field>
              </div>
              <div>
                <span className="label">A bits (LSB → MSB)</span>
                <div className="flex flex-wrap gap-1">
                  {Array.from({ length: width }).map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      className="btn btn-sm mono"
                      aria-label={`Toggle A bit ${i}`}
                      onClick={() => setBit("a", i)}
                      style={{ color: (opA >> i) & 1 ? "var(--accent)" : "var(--text-faint)" }}
                    >
                      {(opA >> i) & 1}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className="label">B bits (LSB → MSB)</span>
                <div className="flex flex-wrap gap-1">
                  {Array.from({ length: width }).map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      className="btn btn-sm mono"
                      aria-label={`Toggle B bit ${i}`}
                      onClick={() => setBit("b", i)}
                      style={{ color: (opB >> i) & 1 ? "var(--accent)" : "var(--text-faint)" }}
                    >
                      {(opB >> i) & 1}
                    </button>
                  ))}
                </div>
              </div>
              {(op === "ADD" || op === "SUB") && (
                <div className="w-40">
                  <Toggle label="carry-in" value={carryIn} onChange={setCarryIn} tone="amber" />
                </div>
              )}
            </div>
          </Panel>

          <div className="grid gap-4">
            <Panel title="Datapath" description={`${alu.fn} — ${alu.detail}`}>
              <svg viewBox="0 0 640 260" className="w-full" role="img" aria-label="ALU datapath schematic">
                <defs>
                  <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--accent)" />
                  </marker>
                </defs>
                {/* operands */}
                <g className="mono" fontSize="13">
                  <rect x="16" y="40" width="110" height="46" rx="8" fill="var(--panel-2)" stroke="var(--line-strong)" />
                  <text x="71" y="68" textAnchor="middle" fill="var(--text)">A = {alu.a.toString(2).padStart(width, "0")}</text>
                  <rect x="16" y="150" width="110" height="46" rx="8" fill="var(--panel-2)" stroke="var(--line-strong)" />
                  <text x="71" y="178" textAnchor="middle" fill="var(--text)">B = {alu.b.toString(2).padStart(width, "0")}</text>
                  <rect x="240" y="60" width="160" height="120" rx="12" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="2" />
                  <text x="320" y="105" textAnchor="middle" fill="var(--accent)" fontSize="22" fontWeight="700">ALU</text>
                  <text x="320" y="132" textAnchor="middle" fill="var(--text-dim)" fontSize="13">{ALU_OPS.find((o) => o.id === op)?.code} · {op}</text>
                  <text x="320" y="156" textAnchor="middle" fill="var(--text-faint)" fontSize="11">{alu.fn}</text>
                  <rect x="500" y="100" width="120" height="46" rx="8" fill="var(--panel-2)" stroke="var(--accent-2)" />
                  <text x="560" y="128" textAnchor="middle" fill="var(--accent-2)">F = {alu.result.toString(2).padStart(width, "0")}</text>
                  <rect x="240" y="206" width="160" height="38" rx="8" fill="var(--panel-2)" stroke="var(--amber)" />
                  <text x="320" y="230" textAnchor="middle" fill="var(--amber)" fontSize="12">
                    C={alu.flags.C} Z={alu.flags.Z} S={alu.flags.S} V={alu.flags.V}
                  </text>
                </g>
                <g stroke="var(--accent)" strokeWidth="2" fill="none" markerEnd="url(#arrow)">
                  <path d="M 126 63 C 180 63, 200 100, 236 100" />
                  <path d="M 126 173 C 180 173, 200 140, 236 140" />
                  <path d="M 400 120 L 496 120" />
                  <path d="M 320 180 L 320 204" stroke="var(--amber)" />
                </g>
              </svg>
            </Panel>

            <div className="grid gap-2 sm:grid-cols-2">
              <Panel title="Result" flat>
                <div className="grid gap-3">
                  <Bits value={alu.result} width={width} label="F (MSB first)" />
                  <div className="grid grid-cols-3 gap-2">
                    <Stat label="binary" value={alu.result.toString(2).padStart(width, "0")} />
                    <Stat label="unsigned" value={alu.result.toString()} tone="green" />
                    <Stat label="signed" value={alu.signed.result.toString()} tone="amber" />
                  </div>
                </div>
              </Panel>
              <Panel title="Flags" description="CF and OF are independent: CF tracks unsigned carry/borrow, OF tracks signed overflow." flat>
                <div className="grid grid-cols-2 gap-2">
                  <Stat label="CF carry" value={alu.flags.C} tone={alu.flags.C ? "amber" : undefined} />
                  <Stat label="ZF zero" value={alu.flags.Z} tone={alu.flags.Z ? "green" : undefined} />
                  <Stat label="SF sign" value={alu.flags.S} />
                  <Stat label="OF overflow" value={alu.flags.V} tone={alu.flags.V ? "amber" : undefined} />
                </div>
                <div className="mt-3">
                  <Banner tone={alu.flags.V ? "warn" : "info"}>
                    {alu.flags.V
                      ? `Signed overflow: ${alu.signed.a} ${op === "SUB" ? "−" : "+"} ${alu.signed.b} = ${alu.signed.result} does not fit in ${width} bits.`
                      : `No signed overflow — ${alu.signed.a} and ${alu.signed.b} produce ${alu.signed.result}, which fits in ${width} bits.`}
                  </Banner>
                </div>
              </Panel>
            </div>
          </div>
        </div>
      )}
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
