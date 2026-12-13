"use client";

import { useMemo, useState } from "react";
import { Banner, Bits, Field, Panel, Seg, Stat } from "@/components/ui";
import { parseRadix, type Base } from "@/lib/number/convert";
import {
  LOGIC_SYMBOL,
  SHIFT_LABEL,
  SIGNED_LABEL,
  decodeSigned,
  encodeSigned,
  logic,
  shift,
  signedOf,
  toBin,
  type LogicOp,
  type ShiftOp,
  type SignedMode,
} from "@/lib/number/arithmetic";

export function SignedPanel() {
  const [width, setWidth] = useState(8);
  const [valueText, setValueText] = useState("-5");
  const [base, setBase] = useState<Base>(10);
  const [logicOp, setLogicOp] = useState<LogicOp>("and");
  const [aText, setAText] = useState("11001010");
  const [bText, setBText] = useState("10101010");
  const [logicBase, setLogicBase] = useState<Base>(2);
  const [shiftOp, setShiftOp] = useState<ShiftOp>("shl");
  const [amount, setAmount] = useState(1);

  const parsed = parseRadix(valueText, base);
  const value = parsed.ok ? parsed.value.int : 0n;
  const modes: SignedMode[] = ["signmag", "ones", "twos"];

  const encodings = useMemo(
    () =>
      modes.map((m) => {
        const enc = encodeSigned(value, width, m);
        return { mode: m, enc };
      }),
    [value, width]
  );

  const a = parseRadix(aText, logicBase);
  const b = parseRadix(bText, logicBase);
  const logicResult = a.ok && b.ok ? logic(logicOp, a.value.int, b.value.int, width) : null;
  const logicRows = useMemo(() => {
    const rows: { pos: number; a: number; b: number; and: number; or: number; xor: number }[] = [];
    for (let i = 0; i < width; i++) {
      const av = a.ok ? Number((a.value.int >> BigInt(i)) & 1n) : 0;
      const bv = b.ok ? Number((b.value.int >> BigInt(i)) & 1n) : 0;
      rows.push({ pos: i, a: av, b: bv, and: av & bv, or: av | bv, xor: av ^ bv });
    }
    return rows;
  }, [a, b, width]);

  const sh = parsed.ok ? shift(shiftOp, value, width, amount) : null;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Signed representation" description="The same decimal value encoded three different ways at a chosen word width. Values that do not fit are reported instead of silently wrapped.">
        <div className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Value">
              <input className="input mono" value={valueText} spellCheck={false} onChange={(e) => setValueText(e.target.value)} aria-invalid={!parsed.ok} />
            </Field>
            <Field label="Base of the input">
              <Seg ariaLabel="Input base" value={String(base)} onChange={(v) => setBase(Number(v) as Base)} options={[2, 8, 10, 16].map((x) => ({ value: String(x), label: String(x) }))} />
            </Field>
          </div>
          <Field label="Word width">
            <Seg ariaLabel="Word width" value={String(width)} onChange={(v) => setWidth(Number(v))} options={[4, 8, 16].map((x) => ({ value: String(x), label: `${x}-bit` }))} />
          </Field>
          {!parsed.ok && <Banner tone="error">{parsed.error}</Banner>}
        </div>

        <div className="mt-4 grid gap-3">
          {encodings.map(({ mode, enc }) => (
            <div key={mode} className="panel-flat px-3 py-3">
              <div className="flex items-center justify-between gap-2">
                <span className="eyebrow">{SIGNED_LABEL[mode]}</span>
                {enc.ok ? (
                  <span className="mono text-xs text-[var(--accent)]">{toBin(enc.bits, width)}</span>
                ) : (
                  <span className="text-xs text-[var(--danger)]">not representable</span>
                )}
              </div>
              {enc.ok ? (
                <>
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <Bits value={enc.bits} width={width} />
                    <span className="mono text-xs text-[var(--text-dim)]">hex {toBin(enc.bits, width).length <= 8 ? enc.bits.toString(16).toUpperCase().padStart(Math.ceil(width / 4), "0") : enc.bits.toString(16).toUpperCase()}</span>
                    <span className="mono text-xs text-[var(--text-dim)]">decoded {decodeSigned(enc.bits, width, mode).toString()}</span>
                  </div>
                  <p className="mt-2 text-[0.74rem] text-[var(--text-faint)]">{enc.note}</p>
                </>
              ) : (
                <p className="mt-2 text-[0.74rem] text-[var(--danger)]">{enc.error}</p>
              )}
            </div>
          ))}
          <p className="text-[0.76rem] leading-relaxed text-[var(--text-dim)]">
            Two's complement is the standard on the 8086: addition and subtraction are identical circuits for signed and unsigned numbers, and the
            range is asymmetric (−2ⁿ⁻¹ … 2ⁿ⁻¹−1).
          </p>
        </div>
      </Panel>

      <div className="grid gap-4">
        <Panel title="Bitwise playground" description={`Evaluate ${LOGIC_SYMBOL[logicOp]} bit by bit at the selected width.`}>
          <div className="grid gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Operator">
                <Seg ariaLabel="Logic operator" value={logicOp} onChange={setLogicOp} options={(["and", "or", "xor", "not"] as LogicOp[]).map((o) => ({ value: o, label: LOGIC_SYMBOL[o] }))} />
              </Field>
              <Field label="Base">
                <Seg ariaLabel="Operand base" value={String(logicBase)} onChange={(v) => setLogicBase(Number(v) as Base)} options={[2, 8, 10, 16].map((x) => ({ value: String(x), label: String(x) }))} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Operand A">
                <input className="input mono" value={aText} spellCheck={false} onChange={(e) => setAText(e.target.value)} aria-invalid={!a.ok} />
              </Field>
              <Field label="Operand B" hint={logicOp === "not" ? "ignored for NOT" : undefined}>
                <input className="input mono" value={bText} spellCheck={false} onChange={(e) => setBText(e.target.value)} disabled={logicOp === "not"} aria-invalid={!b.ok} />
              </Field>
            </div>
            {(!a.ok || (!b.ok && logicOp !== "not")) && (
              <Banner tone="error">{!a.ok && !a.ok ? (a as { ok: false; error: string }).error : (b as { ok: false; error: string }).error}</Banner>
            )}
            {logicResult != null && (
              <>
                <Bits value={logicResult} width={width} label={`${LOGIC_SYMBOL[logicOp]} result`} />
                <div className="overflow-x-auto">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>bit</th>
                        <th>A</th>
                        <th>B</th>
                        <th>AND</th>
                        <th>OR</th>
                        <th>XOR</th>
                      </tr>
                    </thead>
                    <tbody>
                      {logicRows.map((r) => (
                        <tr key={r.pos}>
                          <td className="text-[var(--text-faint)]">2^{r.pos}</td>
                          <td className={r.a ? "text-[var(--accent)]" : ""}>{r.a}</td>
                          <td className={r.b ? "text-[var(--accent)]" : ""}>{r.b}</td>
                          <td className={r.and ? "text-[var(--accent-2)]" : "text-[var(--text-faint)]"}>{r.and}</td>
                          <td className={r.or ? "text-[var(--accent-2)]" : "text-[var(--text-faint)]"}>{r.or}</td>
                          <td className={r.xor ? "text-[var(--accent)]" : "text-[var(--text-faint)]"}>{r.xor}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Stat label="unsigned" value={logicResult.toString()} />
                  <Stat label="signed" value={signedOf(logicResult, width).toString()} tone="green" />
                </div>
              </>
            )}
          </div>
        </Panel>

        <Panel title="Shift operations" description="Left, logical right and arithmetic right shifts, with carry and overflow flags for a single-position shift.">
          <div className="grid gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Shift">
                <Seg ariaLabel="Shift kind" value={shiftOp} onChange={setShiftOp} options={(["shl", "shr", "sar"] as ShiftOp[]).map((s) => ({ value: s, label: s.toUpperCase() }))} />
              </Field>
              <Field label="Amount">
                <input
                  type="number"
                  min={0}
                  max={width}
                  className="input mono w-24"
                  value={amount}
                  onChange={(e) => setAmount(Math.max(0, Math.min(width, Number(e.target.value))))}
                />
              </Field>
            </div>
            {sh && (
              <>
                <Bits value={sh.result} width={width} label={`${SHIFT_LABEL[shiftOp]} → ${sh.result.toString(2).padStart(width, "0")}`} />
                <div className="grid grid-cols-3 gap-2">
                  <Stat label="CF" value={sh.cf} tone={sh.cf ? "amber" : undefined} />
                  <Stat label="OF" value={sh.of ? 1 : 0} tone={sh.of ? "amber" : undefined} />
                  <Stat label="ZF" value={sh.zero ? 1 : 0} tone={sh.zero ? "green" : undefined} />
                </div>
                <p className="text-xs leading-relaxed text-[var(--text-dim)]">{sh.note}</p>
              </>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
