"use client";

import { useMemo, useState } from "react";
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { Banner, Bits, Field, Panel, Seg, Stat } from "@/components/ui";
import { useStepPlayer } from "@/hooks/useStepPlayer";
import { parseRadix, type Base } from "@/lib/number/convert";
import { addBits, divSteps, mulSteps, subBits, toBin, toHex } from "@/lib/number/arithmetic";

type Op = "add" | "sub" | "mul" | "div";
const OPS: { value: Op; label: string; symbol: string }[] = [
  { value: "add", label: "Add", symbol: "+" },
  { value: "sub", label: "Subtract", symbol: "−" },
  { value: "mul", label: "Multiply", symbol: "×" },
  { value: "div", label: "Divide", symbol: "÷" },
];

export function ArithmeticPanel({ log }: { log: (label: string, detail: string) => void }) {
  const [base, setBase] = useState<Base>(2);
  const [width, setWidth] = useState(4);
  const [op, setOp] = useState<Op>("add");
  const [aText, setAText] = useState("101");
  const [bText, setBText] = useState("011");
  const [speed, setSpeed] = useState(600);

  const a = parseRadix(aText, base);
  const b = parseRadix(bText, base);

  const add = useMemo(() => (a.ok && b.ok ? addBits(a.value.int, b.value.int, width) : null), [a, b, width]);
  const sub = useMemo(() => (a.ok && b.ok ? subBits(a.value.int, b.value.int, width) : null), [a, b, width]);
  const mul = useMemo(() => (a.ok && b.ok ? mulSteps(a.value.int, b.value.int, width) : null), [a, b, width]);
  const div = useMemo(() => (a.ok && b.ok ? divSteps(a.value.int, b.value.int, width) : null), [a, b, width]);

  const columnCount =
    op === "add" ? add?.columns.length ?? 0 : op === "sub" ? sub?.columns.length ?? 0 : op === "mul" ? mul?.rows.length ?? 0 : div?.steps.length ?? 0;
  const player = useStepPlayer(columnCount, speed);

  const resultValue =
    op === "add" ? add?.result ?? null : op === "sub" ? sub?.result ?? null : op === "mul" ? mul?.product ?? null : div?.quotient ?? null;

  const error = !a.ok ? a.error : !b.ok ? b.error : op === "div" && div?.error ? div.error : null;
  const activeIndex = player.index;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <Panel title="Operation" description="Operands are read in the selected base and evaluated at the selected machine word width.">
        <div className="grid gap-3">
          <Field label="Operand base">
            <Seg
              ariaLabel="Operand base"
              value={String(base)}
              onChange={(v) => setBase(Number(v) as Base)}
              options={[2, 8, 10, 16].map((b) => ({ value: String(b), label: String(b) }))}
            />
          </Field>
          <Field label="Operation">
            <Seg ariaLabel="Operation" value={op} onChange={setOp} options={OPS.map((o) => ({ value: o.value, label: o.label }))} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Operand A (${base})`} htmlFor="op-a">
              <input id="op-a" className="input mono" value={aText} spellCheck={false} onChange={(e) => setAText(e.target.value)} aria-invalid={!a.ok} />
            </Field>
            <Field label={`Operand B (${base})`} htmlFor="op-b">
              <input id="op-b" className="input mono" value={bText} spellCheck={false} onChange={(e) => setBText(e.target.value)} aria-invalid={!b.ok} />
            </Field>
          </div>
          <Field label="Bit width" hint="Results are masked to this width; flags are computed on the stored result.">
            <Seg ariaLabel="Bit width" value={String(width)} onChange={(v) => setWidth(Number(v))} options={[4, 8, 16, 32].map((w) => ({ value: String(w), label: `${w}-bit` }))} />
          </Field>
          {error && <Banner tone="error">{error}</Banner>}
          {!error && add && (
            <div className="grid grid-cols-2 gap-2">
              <Stat label="A decimal" value={add.signedA.toString()} />
              <Stat label="B decimal" value={add.signedB.toString()} />
            </div>
          )}
        </div>

        <div className="mt-4 grid gap-2">
          <div className="panel-flat flex items-center justify-between px-3 py-2">
            <span className="eyebrow">result</span>
            <span className="mono text-lg font-bold text-[var(--accent)]">
              {resultValue == null ? "—" : toBin(resultValue, Math.max(width, op === "mul" ? width * 2 : width))}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Stat label="decimal" value={resultValue == null ? "—" : resultValue.toString(10)} tone="green" />
            <Stat label="octal" value={resultValue == null ? "—" : resultValue.toString(8)} />
            <Stat label="hex" value={resultValue == null ? "—" : toHex(resultValue, width)} tone="amber" />
          </div>
        </div>
      </Panel>

      <div className="grid gap-4">
        <Panel
          title={OPS.find((o) => o.value === op)?.label ?? ""}
          description={
            op === "add"
              ? "Ripple-carry addition, least significant bit first. Each column shows the XOR/AND/OR relationships that produce sum and carry."
              : op === "sub"
                ? "Ripple-borrow subtraction. Each column borrows from the next when a − b − borrow would go below zero."
                : op === "mul"
                  ? "Shift-and-add multiplication: one partial row per set bit of the multiplier."
                  : "Restoring binary long division: one quotient bit per step."
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="btn btn-sm" onClick={player.prev} disabled={activeIndex === 0} aria-label="Previous step">
                <SkipBack size={13} />
              </button>
              <button type="button" className="btn btn-sm" onClick={player.toggle} aria-label={player.playing ? "Pause" : "Play"}>
                {player.playing ? <Pause size={13} /> : <Play size={13} />}
                {player.playing ? "pause" : "play"}
              </button>
              <button type="button" className="btn btn-sm" onClick={player.next} disabled={player.done} aria-label="Next step">
                <SkipForward size={13} />
              </button>
              <button type="button" className="btn btn-sm" onClick={player.reset} aria-label="Reset">
                <RotateCcw size={13} />
              </button>
              <label className="flex items-center gap-2 text-[0.7rem] text-[var(--text-faint)]">
                speed
                <input
                  type="range"
                  min={100}
                  max={1400}
                  step={100}
                  value={1500 - speed}
                  onChange={(e) => setSpeed(1500 - Number(e.target.value))}
                  aria-label="Animation speed"
                />
              </label>
            </div>
          }
        >
          {error ? (
            <Banner tone="error">{error}</Banner>
          ) : op === "add" && add ? (
            <div className="space-y-4">
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Bit</th>
                      <th>A</th>
                      <th>B</th>
                      <th>Cᵢₙ</th>
                      <th>XOR</th>
                      <th>AND terms</th>
                      <th>Sum</th>
                      <th>Cₒᵤₜ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {add.columns.map((c) => {
                      const xor = c.a ^ c.b ^ c.carryIn;
                      const andTerms = [c.a & c.b, c.carryIn & (c.a ^ c.b)].filter((x) => x === 1).length;
                      const visible = c.pos <= activeIndex;
                      const active = c.pos === activeIndex;
                      return (
                        <tr
                          key={c.pos}
                          style={{
                            opacity: visible ? 1 : 0.32,
                            background: active ? "var(--accent-soft)" : undefined,
                          }}
                        >
                          <td className="text-[var(--text-faint)]">2^{c.pos}</td>
                          <td className={c.a ? "text-[var(--accent)]" : ""}>{c.a}</td>
                          <td className={c.b ? "text-[var(--accent)]" : ""}>{c.b}</td>
                          <td className={c.carryIn ? "text-[var(--amber)]" : ""}>{c.carryIn}</td>
                          <td className={xor ? "text-[var(--accent-2)]" : ""}>{xor}</td>
                          <td className="text-[var(--text-faint)]">{andTerms} active</td>
                          <td className={`font-bold ${c.sum ? "text-[var(--accent)]" : "text-[var(--text-dim)]"}`}>{c.sum}</td>
                          <td className={c.carryOut ? "font-bold text-[var(--amber)]" : "text-[var(--text-faint)]"}>{c.carryOut}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-dim)]">
                sum = A ⊕ B ⊕ Cᵢₙ · carry = (A·B) + (Cᵢₙ·(A⊕B)) — column {Math.min(activeIndex + 1, add.columns.length)} of {add.columns.length}:{" "}
                <span className="mono text-[var(--text)]">{add.columns[Math.min(activeIndex, add.columns.length - 1)]?.label}</span>
              </p>
              <Bits value={add.result} width={width} label="Result bits (MSB first)" />
              <div className="grid gap-2 sm:grid-cols-4">
                <Stat label="carry flag" value={add.carryOut} tone={add.carryOut ? "amber" : undefined} />
                <Stat label="zero flag" value={add.zero ? 1 : 0} tone={add.zero ? "green" : undefined} />
                <Stat label="sign flag" value={add.sign ? 1 : 0} />
                <Stat label="overflow (signed)" value={add.overflow ? 1 : 0} tone={add.overflow ? "amber" : undefined} />
              </div>
              <Banner tone={add.overflow ? "warn" : "info"}>
                {add.overflow
                  ? `Signed overflow: ${add.signedA} + ${add.signedB} = ${add.signedA + add.signedB} cannot be stored in ${width} bits (result reads as ${add.signedResult}).`
                  : `No signed overflow: ${add.signedA} + ${add.signedB} = ${add.signedResult} fits in ${width} bits.${add.carryOut ? " Carry-out is set — that is an unsigned overflow, not a signed one." : ""}`}
              </Banner>
            </div>
          ) : op === "sub" && sub ? (
            <div className="space-y-4">
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Bit</th>
                      <th>A</th>
                      <th>B</th>
                      <th>Borrow in</th>
                      <th>Difference</th>
                      <th>Borrow out</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sub.columns.map((c) => (
                      <tr key={c.pos} style={{ opacity: c.pos <= activeIndex ? 1 : 0.32, background: c.pos === activeIndex ? "var(--accent-soft)" : undefined }}>
                        <td className="text-[var(--text-faint)]">2^{c.pos}</td>
                        <td>{c.a}</td>
                        <td>{c.b}</td>
                        <td className={c.borrowIn ? "text-[var(--amber)]" : "text-[var(--text-faint)]"}>{c.borrowIn}</td>
                        <td className="font-bold text-[var(--accent)]">{c.diff}</td>
                        <td className={c.borrowOut ? "text-[var(--amber)]" : "text-[var(--text-faint)]"}>{c.borrowOut}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mono text-xs text-[var(--text-dim)]">{sub.viaTwosComplement}</p>
              <Bits value={sub.result} width={width} label="Difference (MSB first)" />
              <div className="grid gap-2 sm:grid-cols-4">
                <Stat label="borrow out" value={sub.borrowOut} tone={sub.borrowOut ? "amber" : undefined} />
                <Stat label="zero flag" value={sub.zero ? 1 : 0} tone={sub.zero ? "green" : undefined} />
                <Stat label="sign flag" value={sub.sign ? 1 : 0} />
                <Stat label="overflow" value={sub.overflow ? 1 : 0} tone={sub.overflow ? "amber" : undefined} />
              </div>
            </div>
          ) : op === "mul" && mul ? (
            <div className="space-y-3">
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Multiplicand shifted</th>
                      <th>Value</th>
                      <th>Visible</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mul.rows.map((r, i) => (
                      <tr key={i} style={{ opacity: i <= activeIndex ? 1 : 0.32, background: i === activeIndex ? "var(--accent-soft)" : undefined }}>
                        <td className="text-[var(--text-faint)]">{i}</td>
                        <td>{r.shifted}</td>
                        <td className="text-[var(--text-dim)]">{r.value}</td>
                        <td className="text-[var(--accent-2)]">{i <= activeIndex ? "✓" : ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <Stat label="product (2w bits)" value={mul.fullBinary} />
                <Stat label="decimal" value={mul.product.toString()} tone="green" />
                <Stat label="exceeds width" value={mul.overflow ? "yes" : "no"} tone={mul.overflow ? "amber" : undefined} />
              </div>
            </div>
          ) : div && !div.error ? (
            <div className="space-y-3">
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Remainder</th>
                      <th>Trial</th>
                      <th>Q bit</th>
                      <th>Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {div.steps.map((s) => (
                      <tr key={s.step} style={{ opacity: s.step <= activeIndex + 1 ? 1 : 0.32, background: s.step === activeIndex + 1 ? "var(--accent-soft)" : undefined }}>
                        <td>{s.step}</td>
                        <td>{s.remainder}</td>
                        <td className="text-[var(--text-dim)]">{s.trial}</td>
                        <td className="font-bold text-[var(--accent)]">{s.quotientBit}</td>
                        <td className="text-[var(--text-dim)]">{s.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <Stat label="quotient" value={div.quotient.toString()} />
                <Stat label="remainder" value={div.remainder.toString()} tone="green" />
                <Stat label="identity" value={`${div.dividend} = ${div.quotient}×${div.divisor} + ${div.remainder}`} tone="amber" />
              </div>
            </div>
          ) : (
            <Banner tone="error">{div?.error ?? "Unable to evaluate."}</Banner>
          )}
        </Panel>
      </div>
    </div>
  );
}
