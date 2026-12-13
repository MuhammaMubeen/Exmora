"use client";

import { useMemo, useState } from "react";
import { ArrowRight, ListOrdered, Table2 } from "lucide-react";
import { Banner, Bits, EmptyState, Field, Panel, Seg, Stat } from "@/components/ui";
import {
  BASES,
  BASE_NAME,
  BASE_SUBSCRIPT,
  conversionSteps,
  convertRadix,
  parseRadix,
  placeValues,
  toDecimalText,
  type Base,
} from "@/lib/number/convert";

export function ConvertPanel() {
  const [input, setInput] = useState("101");
  const [from, setFrom] = useState<Base>(2);
  const [to, setTo] = useState<Base>(10);

  const parsed = useMemo(() => parseRadix(input, from), [input, from]);
  const result = useMemo(() => convertRadix(input, from, to), [input, from, to]);
  const steps = useMemo(() => conversionSteps(input, from, to), [input, from, to]);
  const places = useMemo(() => placeValues(input, from), [input, from]);
  const decimal = useMemo(() => (parsed.ok ? toDecimalText(parsed.value, from) : ""), [parsed, from]);

  const swap = () => {
    setFrom(to);
    setTo(from);
    if (result.ok) setInput(result.normalized);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Panel title="Converter" description="Enter a value, choose the source base and the target base. Digits are validated against the selected base.">
        <div className="grid gap-3">
          <Field label="Source base" htmlFor="src-base">
            <Seg
              ariaLabel="Source base"
              value={String(from)}
              onChange={(v) => setFrom(Number(v) as Base)}
              options={BASES.map((b) => ({ value: String(b), label: `${BASE_NAME[b]} ${b}` }))}
            />
          </Field>
          <Field label="Value" htmlFor="conv-input" hint={parsed.ok ? `Parsed: ${parsed.normalized}${BASE_SUBSCRIPT[from]}` : undefined}>
            <input
              id="conv-input"
              className="input mono text-base"
              value={input}
              spellCheck={false}
              onChange={(e) => setInput(e.target.value)}
              placeholder="e.g. 1011.01"
              aria-invalid={!parsed.ok}
            />
          </Field>
          <div className="flex items-end gap-2">
            <Field label="Target base" htmlFor="tgt-base">
              <Seg
                ariaLabel="Target base"
                value={String(to)}
                onChange={(v) => setTo(Number(v) as Base)}
                options={BASES.map((b) => ({ value: String(b), label: `${BASE_NAME[b]} ${b}` }))}
              />
            </Field>
            <button type="button" className="btn btn-sm mb-1" onClick={swap} title="Swap bases">
              ⇄ swap
            </button>
          </div>
          {!parsed.ok && <Banner tone="error">{parsed.error}</Banner>}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {BASES.map((b) => {
            const r = convertRadix(input, from, b);
            return (
              <div
                key={b}
                className={`panel-flat px-3 py-2 ${b === to ? "border-[color-mix(in_srgb,var(--accent)_55%,transparent)]" : ""}`}
              >
                <div className="eyebrow">{BASE_NAME[b]}</div>
                <div className="mono mt-1 break-all text-sm font-bold text-[var(--text)]">
                  {r.ok ? r.normalized : "—"}
                  <span className="text-[var(--text-faint)]">{BASE_SUBSCRIPT[b]}</span>
                </div>
              </div>
            );
          })}
        </div>
        {decimal && (
          <p className="mt-3 text-xs text-[var(--text-dim)]">
            Exact decimal: <span className="mono text-[var(--text)]">{decimal}</span>
          </p>
        )}
      </Panel>

      <Panel
        title="How the result is produced"
        description={steps.route}
        actions={
          <span className="chip">
            <ListOrdered size={12} /> {steps.steps.length} steps
          </span>
        }
      >
        {steps.steps.length === 0 ? (
          <EmptyState title="No steps to show" body="Correct the input value and the algorithm will be traced." />
        ) : (
          <ol className="space-y-3">
            {steps.steps.map((s) => (
              <li key={s.n} className="flex gap-3">
                <span className="mono grid h-6 w-6 shrink-0 place-items-center rounded-md border border-[var(--line-strong)] text-[0.7rem] font-bold text-[var(--accent)]">
                  {s.n}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{s.title}</p>
                  <pre className="mono mt-1 whitespace-pre-wrap break-words text-[0.76rem] leading-relaxed text-[var(--text-dim)]">
                    {s.detail}
                  </pre>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Panel>

      <Panel title="Place values" description={`Positional weights of ${input || "—"} in ${BASE_NAME[from]} — each digit contributes digit × base^position.`} flat>
        {places.length === 0 ? (
          <EmptyState title="Nothing to expand" body="Enter a valid value in the selected base." />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Digit</th>
                  <th>Position</th>
                  <th>Weight</th>
                  <th>Contribution</th>
                </tr>
              </thead>
              <tbody>
                {places.map((p, i) => (
                  <tr key={i}>
                    <td className="font-bold text-[var(--accent)]">{p.digit}</td>
                    <td>{p.power}</td>
                    <td>{p.weight}</td>
                    <td>{p.contribution}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel title="32-bit view" description="The parsed value as a bit string, with the sign handled as text (the encoding panel covers signed machine representations)." flat>
        {parsed.ok ? (
          <div className="grid gap-3">
            <Bits value={parsed.value.int} width={32} label={`${BASE_NAME[from]} integer · 32 bits`} />
            <div className="flex items-center gap-2 text-xs text-[var(--text-dim)]">
              <ArrowRight size={14} className="text-[var(--accent)]" />
              magnitude {parsed.value.int.toString(10)} · {places.length} significant digit{places.length === 1 ? "" : "s"}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="binary" value={result.ok ? convertRadix(input, from, 2).ok ? (convertRadix(input, from, 2) as { ok: true; normalized: string }).normalized : "—" : "—"} />
              <Stat label="octal" value={convertRadix(input, from, 8).ok ? (convertRadix(input, from, 8) as { ok: true; normalized: string }).normalized : "—"} />
              <Stat label="decimal" value={decimal || "—"} tone="green" />
              <Stat label="hex" value={convertRadix(input, from, 16).ok ? (convertRadix(input, from, 16) as { ok: true; normalized: string }).normalized : "—"} tone="amber" />
            </div>
          </div>
        ) : (
          <EmptyState title="Invalid value" body={parsed.error} />
        )}
      </Panel>
    </div>
  );
}
