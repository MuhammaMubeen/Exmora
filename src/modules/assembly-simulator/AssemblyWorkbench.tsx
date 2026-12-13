"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import {
  ChevronRight,
  Download,
  Pause,
  Play,
  RotateCcw,
  Save,
  SkipForward,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import { Banner, Panel } from "@/components/ui";
import { assemble, unitSummary } from "@/lib/asm/assembler";
import { createCpu, getReg, loadUnit, physical } from "@/lib/asm/cpu";
import { RUN_STEP_LIMIT, run, step } from "@/lib/asm/exec";
import { EXAMPLES } from "@/lib/asm/examples";
import { deleteRecord, logActivity, readCollection, saveRecord, type SavedRecord } from "@/lib/prefs";
import type { CpuState, Unit } from "@/lib/asm/types";

const STARTER = `; BYTEFORGE STUDIO — 8086 assembly simulator
; Assemble (Ctrl+Enter), then Run (F5) or Step (F10).

        MOV AX, 5
        MOV BX, 3
        ADD AX, BX      ; AX = 8
        HLT`;

const HEX16 = (v: number) => v.toString(16).toUpperCase().padStart(4, "0");
const HEX8 = (v: number) => v.toString(16).toUpperCase().padStart(2, "0");

const KEYWORDS = new Set(
  ("mov xchg lea push pop add adc sub sbb inc dec mul imul div idiv neg cmp and or xor not test " +
    "shl shr sal sar rol ror rcl rcr jmp je jz jne jnz jc jnc ja jae jb jbe jg jge jl jle call ret " +
    "loop loope loopne nop hlt int cli sti cld std stc clc cmc").split(" ")
);
const REGS = new Set(
  ("ax bx cx dx sp bp si di ah al bh bl ch cl dh dl cs ds ss es ip").split(" ")
);

/** Tiny tokenizer used only for editor colouring (never for execution). */
function highlight(line: string): { text: string; cls: string }[] {
  const commentAt = (() => {
    let q: string | null = null;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) {
        if (ch === q) q = null;
        continue;
      }
      if (ch === "'" || ch === '"') q = ch;
      else if (ch === ";") return i;
    }
    return -1;
  })();

  const code = commentAt >= 0 ? line.slice(0, commentAt) : line;
  const comment = commentAt >= 0 ? line.slice(commentAt) : "";
  const out: { text: string; cls: string }[] = [];
  const re = /([A-Za-z_@?][\w@?]*|'[^']*'|"[^"]*"|\s+|[^\sA-Za-z_@?]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code))) {
    const token = m[0];
    let cls = "";
    if (/^['"]/.test(token)) cls = "text-[var(--accent-2)]";
    else if (KEYWORDS.has(token.toLowerCase())) cls = "text-[var(--accent)] font-semibold";
    else if (REGS.has(token.toLowerCase())) cls = "text-[var(--amber)]";
    else if (/^\d|^0x|^0b/i.test(token) || /^[0-9a-f]+h$/i.test(token) || /^[01]+b$/i.test(token)) cls = "text-[#c4b5fd]";
    else if (/^[A-Za-z_@?][\w@?]*$/.test(token)) cls = "text-[var(--text-dim)]";
    out.push({ text: token, cls });
  }
  if (comment) out.push({ text: comment, cls: "text-[var(--text-faint)] italic" });
  return out;
}

function FlagChip({ name, value }: { name: string; value: 0 | 1 }) {
  return (
    <span
      className="mono rounded-md border px-2 py-1 text-[0.72rem] font-bold"
      style={{
        borderColor: value ? "var(--accent)" : "var(--line)",
        background: value ? "var(--accent-soft)" : "transparent",
        color: value ? "var(--accent)" : "var(--text-faint)",
      }}
      title={`${name} = ${value}`}
    >
      {name}
      <span className="ml-1">{value}</span>
    </span>
  );
}

function RegRow({ name, value, size, active }: { name: string; value: number; size: 8 | 16; active?: boolean }) {
  return (
    <div
      className="flex items-center justify-between gap-2 rounded-md border px-2 py-1.5"
      style={{ borderColor: active ? "var(--accent)" : "var(--line)", background: active ? "var(--accent-soft)" : "transparent" }}
    >
      <span className="mono text-[0.74rem] font-bold text-[var(--text-dim)]">{name}</span>
      <span className="mono text-[0.78rem] font-bold" style={{ color: active ? "var(--accent)" : "var(--text)" }}>
        {HEX16(value).slice(size === 8 ? 2 : 0)}
        <span className="ml-1.5 text-[0.68rem] font-normal text-[var(--text-faint)]">
          {size === 8 ? value.toString(2).padStart(8, "0") : value.toString(2).padStart(16, "0")}
        </span>
      </span>
    </div>
  );
}

export function AssemblyWorkbench({ log }: { log: (label: string, detail: string) => void }) {
  const [source, setSource] = useState(STARTER);
  const [unit, setUnit] = useState<Unit>(() => assemble(STARTER));
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(300);
  const [memSeg, setMemSeg] = useState<"DS" | "CS" | "SS" | "ES">("DS");
  const [memOffset, setMemOffset] = useState("0100");
  const [name, setName] = useState("Addition of two numbers");
  const [saved, setSaved] = useState<SavedRecord[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const cpuRef = useRef<CpuState>(createCpu());
  const [, forceTick] = useReducer((x: number) => x + 1, 0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const preRef = useRef<HTMLPreElement>(null);

  useEffect(() => setSaved(readCollection("programs")), []);

  const errors = unit.errors;
  const cpu = cpuRef.current;

  const assembleNow = useCallback(
    (src = source) => {
      const next = assemble(src);
      setUnit(next);
      const fresh = createCpu();
      loadUnit(fresh, next);
      cpuRef.current = fresh;
      setRunning(false);
      forceTick();
      if (next.errors.length === 0) {
        setNotice(`Assembled OK — ${unitSummary(next)}.`);
        log("Assembly", `Assembled program (${next.instructions.length} instructions)`);
      } else {
        setNotice(`${next.errors.length} assembly error(s).`);
      }
      return next;
    },
    [source, log]
  );

  const reset = useCallback(() => {
    const fresh = createCpu();
    loadUnit(fresh, unit);
    cpuRef.current = fresh;
    setRunning(false);
    forceTick();
    setNotice("CPU state reset to the assembled program.");
  }, [unit]);

  const stepOnce = useCallback(() => {
    const res = step(cpuRef.current, unit);
    forceTick();
    if (res.status !== "ok") {
      setRunning(false);
      setNotice(res.message ?? (res.status === "halt" ? "Halted." : "Error."));
      if (res.status === "halt") log("Assembly", `Program halted after ${cpuRef.current.steps} steps`);
    }
    return res;
  }, [unit, log]);

  const toggleRun = useCallback(() => {
    if (running) {
      setRunning(false);
      return;
    }
    if (unit.errors.length) {
      setNotice("Fix assembly errors before running.");
      return;
    }
    if (cpuRef.current.halted) reset();
    setRunning(true);
    setNotice(null);
    log("Assembly", "Run started");
  }, [running, unit.errors.length, reset, log]);

  // execution loop
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const res = step(cpuRef.current, unit);
      forceTick();
      if (res.status !== "ok") {
        setRunning(false);
        setNotice(res.message ?? (res.status === "halt" ? "Halted." : "Error."));
      } else if (cpuRef.current.steps >= RUN_STEP_LIMIT) {
        setRunning(false);
        setNotice(`Step limit ${RUN_STEP_LIMIT} reached.`);
      }
    }, speed);
    return () => clearInterval(id);
  }, [running, speed, unit]);

  // keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const inEditor = (e.target as HTMLElement)?.tagName === "TEXTAREA";
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        assembleNow();
      }
      if (e.key === "F10") {
        e.preventDefault();
        setRunning(false);
        stepOnce();
      }
      if (e.key === "F5" && !e.shiftKey) {
        e.preventDefault();
        toggleRun();
      }
      if (e.key === "F6") {
        e.preventDefault();
        setRunning(false);
      }
      if (e.key === "F8") {
        e.preventDefault();
        reset();
      }
      if (e.key === "Escape" && inEditor) (e.target as HTMLElement).blur();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [assembleNow, stepOnce, toggleRun, reset]);

  const syncScroll = () => {
    if (preRef.current && textareaRef.current) {
      preRef.current.scrollTop = textareaRef.current.scrollTop;
      preRef.current.scrollLeft = textareaRef.current.scrollLeft;
    }
  };

  const lines = source.split("\n");
  const currentLine = cpu.currentLine;

  const memRows = useMemo(() => {
    const seg = cpu.regs[memSeg];
    let start = 0;
    try {
      start = parseInt(memOffset, 16) || 0;
    } catch {
      start = 0;
    }
    const rows: { offset: number; bytes: number[]; ascii: string }[] = [];
    for (let r = 0; r < 8; r++) {
      const offset = (start + r * 16) & 0xffff;
      const bytes: number[] = [];
      let ascii = "";
      for (let c = 0; c < 16; c++) {
        const b = cpu.memory[physical(seg, offset + c)];
        bytes.push(b);
        ascii += b >= 32 && b < 127 ? String.fromCharCode(b) : ".";
      }
      rows.push({ offset, bytes, ascii });
    }
    return rows;
  }, [cpu, memSeg, memOffset, cpu.steps]);

  const stackRows = useMemo(() => {
    const sp = cpu.regs.SP;
    const rows: { offset: number; value: number }[] = [];
    for (let i = 0; i < 8; i++) {
      const off = (sp + i * 2) & 0xffff;
      const lo = cpu.memory[physical(cpu.regs.SS, off)];
      const hi = cpu.memory[physical(cpu.regs.SS, (off + 1) & 0xffff)];
      rows.push({ offset: off, value: (hi << 8) | lo });
    }
    return rows;
  }, [cpu, cpu.steps]);

  const doSave = () => {
    setSaved(saveRecord("programs", name.trim() || "Untitled program", source));
    setNotice(`Saved "${name}" to this browser.`);
    log("Assembly", `Saved program "${name}"`);
  };

  const doExport = () => {
    const blob = new Blob([JSON.stringify({ app: "byteforge-program", name, source }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name.replace(/[^\w-]+/g, "-").toLowerCase() || "program"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const doImport = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed?.app !== "byteforge-program" || typeof parsed.source !== "string") throw new Error("Not a BYTEFORGE program file.");
        setSource(parsed.source);
        setName(parsed.name ?? "Imported program");
        setNotice("Program imported — press Ctrl+Enter to assemble.");
      } catch (e) {
        setNotice(e instanceof Error ? e.message : "Import failed.");
      }
    };
    reader.readAsText(file);
  };

  const busAddr = cpu.bus ? `${HEX16(cpu.bus.address >> 4)}:${HEX16(cpu.bus.address & 0xf)}` : "—";

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      {/* ---------------- editor + console ---------------- */}
      <div className="grid content-start gap-4">
        <Panel
          title="Assembly editor"
          description="MASM/TASM-style educational syntax. Ctrl+Enter assembles · F5 run · F6 pause · F10 step · F8 reset."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="btn btn-sm btn-primary" onClick={() => assembleNow()}>
                assemble
              </button>
              <button type="button" className="btn btn-sm btn-accent2" onClick={toggleRun} disabled={errors.length > 0}>
                {running ? <Pause size={13} /> : <Play size={13} />}
                {running ? "pause" : "run"}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setRunning(false);
                  stepOnce();
                }}
                disabled={errors.length > 0}
              >
                <SkipForward size={13} /> step
              </button>
              <button type="button" className="btn btn-sm" onClick={reset}>
                <RotateCcw size={13} /> reset
              </button>
              <label className="flex items-center gap-2 text-[0.7rem] text-[var(--text-faint)]">
                speed
                <input
                  type="range"
                  min={40}
                  max={900}
                  step={20}
                  value={1000 - speed}
                  onChange={(e) => setSpeed(1000 - Number(e.target.value))}
                  aria-label="Execution speed"
                />
              </label>
            </div>
          }
        >
          <div className="mb-3 flex flex-wrap gap-2">
            <select
              className="select w-auto min-w-[220px]"
              aria-label="Load example program"
              value=""
              onChange={(e) => {
                const ex = EXAMPLES.find((x) => x.id === e.target.value);
                if (ex) {
                  setSource(ex.source);
                  setName(ex.title);
                  setNotice(`Loaded example: ${ex.title} — ${ex.expected}`);
                  setRunning(false);
                }
              }}
            >
              <option value="">Load an example…</option>
              {EXAMPLES.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title}
                </option>
              ))}
            </select>
            <button type="button" className="btn btn-sm" onClick={() => setSource("")}>
              <Trash2 size={13} /> clear
            </button>
            <label className="btn btn-sm cursor-pointer">
              <Upload size={13} /> import
              <input
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    if (f.size > 256 * 1024) setNotice("File too large (256 KB limit).");
                    else doImport(f);
                  }
                  e.currentTarget.value = "";
                }}
              />
            </label>
            <button type="button" className="btn btn-sm" onClick={doExport}>
              <Download size={13} /> export
            </button>
          </div>

          <div className="relative h-[380px] overflow-hidden rounded-lg border border-[var(--line-strong)] bg-[color-mix(in_srgb,var(--bg)_70%,transparent)]">
            <div className="absolute inset-y-0 left-0 w-11 overflow-hidden border-r border-[var(--line)] bg-[color-mix(in_srgb,var(--bg)_85%,transparent)]">
              {lines.map((_, i) => (
                <div
                  key={i}
                  className="mono flex h-[20.8px] items-center justify-end px-2 text-[0.7rem]"
                  style={{
                    background: currentLine === i + 1 ? "var(--accent-soft)" : undefined,
                    color: currentLine === i + 1 ? "var(--accent)" : "var(--text-faint)",
                  }}
                >
                  {i + 1}
                </div>
              ))}
            </div>
            <pre
              ref={preRef}
              aria-hidden
              className="pointer-events-none absolute inset-0 m-0 overflow-hidden py-3 pl-14 pr-3 text-[0.8rem] leading-[20.8px]"
              style={{
                fontFamily: 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace',
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                tabSize: 4,
              }}
            >
              {lines.map((l, i) => (
                <span
                  key={i}
                  style={{
                    display: "block",
                    minHeight: "20.8px",
                    background: currentLine === i + 1 ? "color-mix(in srgb, var(--accent) 8%, transparent)" : undefined,
                  }}
                >
                  {highlight(l).map((t, j) => (
                    <span key={j} className={t.cls}>
                      {t.text}
                    </span>
                  ))}
                  {l === "" ? " " : ""}
                </span>
              ))}
            </pre>
            <textarea
              ref={textareaRef}
              value={source}
              spellCheck={false}
              aria-label="Assembly source code"
              onScroll={syncScroll}
              onChange={(e) => setSource(e.target.value)}
              className="absolute inset-0 h-full w-full resize-none border-0 bg-transparent px-3 py-3 pl-14 text-transparent caret-[var(--accent)] outline-none"
              style={{
                fontFamily: 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace',
                fontSize: "0.8rem",
                lineHeight: "20.8px",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                tabSize: 4,
              }}
            />
          </div>

          {errors.length > 0 && (
            <div className="mt-3 grid gap-1.5">
              {errors.slice(0, 6).map((e, i) => (
                <button
                  key={i}
                  type="button"
                  className="rounded-md border border-[color-mix(in_srgb,var(--danger)_55%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-1.5 text-left text-xs text-[var(--danger)]"
                  onClick={() => {
                    const ta = textareaRef.current;
                    if (!ta) return;
                    const idx = e.line - 1;
                    const pos = lines.slice(0, idx).join("\n").length + (idx > 0 ? 1 : 0);
                    ta.focus();
                    ta.setSelectionRange(pos, pos + (lines[idx]?.length ?? 0));
                  }}
                >
                  <span className="mono font-bold">line {e.line}</span> · {e.message}
                </button>
              ))}
            </div>
          )}
          {errors.length === 0 && notice && (
            <div className="mt-3">
              <Banner tone={notice.includes("error") ? "error" : "info"}>{notice}</Banner>
            </div>
          )}
        </Panel>

        <Panel title="Output console" description="Program output from INT 21h plus execution status." flat>
          <pre className="mono max-h-40 overflow-auto whitespace-pre-wrap rounded-md border border-[var(--line)] bg-[color-mix(in_srgb,var(--bg)_70%,transparent)] px-3 py-2 text-[0.78rem] leading-relaxed text-[var(--accent-2)]">
            {cpu.output || "— no output yet —"}
          </pre>
          <div className="mt-2 flex flex-wrap gap-2 text-[0.72rem] text-[var(--text-dim)]">
            <span className="chip">steps {cpu.steps}</span>
            <span className="chip">ip {HEX16(cpu.ip)}</span>
            <span className="chip">bus {busAddr}</span>
            <span className="chip" style={{ color: cpu.halted ? "var(--amber)" : "var(--accent-2)" }}>
              {cpu.halted ? (cpu.error ? "faulted" : "halted") : running ? "running" : "ready"}
            </span>
            {cpu.exitCode != null && <span className="chip">exit {cpu.exitCode}</span>}
          </div>
          {cpu.error && (
            <div className="mt-2">
              <Banner tone="error">{cpu.error}</Banner>
            </div>
          )}
        </Panel>

        <Panel title="Saved programs" description="Stored in this browser only — export to move them elsewhere." flat>
          <div className="mb-2 flex flex-wrap gap-2">
            <input className="input max-w-xs" value={name} onChange={(e) => setName(e.target.value)} aria-label="Program name" />
            <button type="button" className="btn btn-sm" onClick={doSave}>
              <Save size={13} /> save
            </button>
          </div>
          {saved.length === 0 ? (
            <p className="text-[0.74rem] text-[var(--text-faint)]">Nothing saved yet.</p>
          ) : (
            <div className="grid gap-1.5">
              {saved.map((s) => (
                <div key={s.id} className="flex items-center gap-2 rounded-md border border-[var(--line)] px-2 py-1.5">
                  <button
                    type="button"
                    className="min-w-0 flex-1 truncate text-left text-xs font-semibold text-[var(--text-dim)] hover:text-[var(--accent)]"
                    onClick={() => {
                      setSource(String(s.payload));
                      setName(s.name);
                      setNotice(`Loaded "${s.name}" — Ctrl+Enter to assemble.`);
                    }}
                  >
                    <ChevronRight size={11} className="mr-1 inline" />
                    {s.name}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${s.name}`}
                    className="text-[var(--text-faint)] hover:text-[var(--danger)]"
                    onClick={() => setSaved(deleteRecord("programs", s.id))}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {/* ---------------- CPU state ---------------- */}
      <div className="grid content-start gap-4">
        <Panel
          title="Current instruction"
          description={unit.errors.length ? "Assemble a valid program to execute." : undefined}
          actions={
            <span className="chip">
              {cpu.steps} / {RUN_STEP_LIMIT}
            </span>
          }
        >
          {cpu.history.length > 0 ? (
            <div className="rounded-md border border-[var(--line)] bg-[color-mix(in_srgb,var(--bg)_65%,transparent)] px-3 py-2">
              <div className="mono text-[0.68rem] text-[var(--text-faint)]">
                line {cpu.history[cpu.history.length - 1].line} · pc {HEX16(cpu.history[cpu.history.length - 1].pc)}
              </div>
              <div className="mono mt-1 text-sm font-bold text-[var(--accent)]">{cpu.history[cpu.history.length - 1].text}</div>
            </div>
          ) : (
            <p className="text-xs text-[var(--text-faint)]">No instruction executed yet.</p>
          )}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(["CF", "ZF", "SF", "OF", "PF", "AF", "IF", "DF"] as const).map((f) => (
              <FlagChip key={f} name={f} value={cpu.flags[f]} />
            ))}
          </div>
        </Panel>

        <Panel title="Registers" description="8-bit registers are live views of their 16-bit parent." flat>
          <div className="grid gap-1.5">
            <RegRow name="AX" value={cpu.regs.AX} size={16} active={cpu.history.length > 0 && cpu.history[cpu.history.length - 1].text.includes("AX")} />
            <div className="grid grid-cols-2 gap-1.5">
              <RegRow name="AH" value={getReg(cpu, "AH")} size={8} />
              <RegRow name="AL" value={getReg(cpu, "AL")} size={8} />
            </div>
            <RegRow name="BX" value={cpu.regs.BX} size={16} />
            <div className="grid grid-cols-2 gap-1.5">
              <RegRow name="BH" value={getReg(cpu, "BH")} size={8} />
              <RegRow name="BL" value={getReg(cpu, "BL")} size={8} />
            </div>
            <RegRow name="CX" value={cpu.regs.CX} size={16} />
            <div className="grid grid-cols-2 gap-1.5">
              <RegRow name="CH" value={getReg(cpu, "CH")} size={8} />
              <RegRow name="CL" value={getReg(cpu, "CL")} size={8} />
            </div>
            <RegRow name="DX" value={cpu.regs.DX} size={16} />
            <div className="grid grid-cols-2 gap-1.5">
              <RegRow name="DH" value={getReg(cpu, "DH")} size={8} />
              <RegRow name="DL" value={getReg(cpu, "DL")} size={8} />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <RegRow name="SP" value={cpu.regs.SP} size={16} />
              <RegRow name="BP" value={cpu.regs.BP} size={16} />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <RegRow name="SI" value={cpu.regs.SI} size={16} />
              <RegRow name="DI" value={cpu.regs.DI} size={16} />
            </div>
            <div className="mt-1 grid grid-cols-2 gap-1.5">
              <RegRow name="CS" value={cpu.regs.CS} size={16} />
              <RegRow name="DS" value={cpu.regs.DS} size={16} />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <RegRow name="SS" value={cpu.regs.SS} size={16} />
              <RegRow name="ES" value={cpu.regs.ES} size={16} />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <RegRow name="IP" value={cpu.ip} size={16} active />
              <div className="flex items-center justify-center rounded-md border border-[var(--line)] px-2 py-1.5">
                <span className="mono text-[0.7rem] text-[var(--text-faint)]">phys {HEX16(physical(cpu.regs.CS, cpu.ip) >> 4)}:{HEX16(cpu.ip)}</span>
              </div>
            </div>
          </div>
        </Panel>

        <Panel
          title="Stack"
          description={`SS:${HEX16(cpu.regs.SP)} — grows downward from FFFEh.`}
          actions={
            <span className="chip">{cpu.regs.SP === 0xfffe ? "empty" : `${(0xfffe - cpu.regs.SP) / 2} words used`}</span>
          }
          flat
        >
          <div className="max-h-44 overflow-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>addr</th>
                  <th>word</th>
                  <th>binary</th>
                </tr>
              </thead>
              <tbody>
                {stackRows.map((r) => (
                  <tr key={r.offset} style={{ background: r.offset === cpu.regs.SP ? "var(--accent-soft)" : undefined }}>
                    <td className="text-[var(--text-faint)]">{HEX16(r.offset)}</td>
                    <td className="text-[var(--accent)]">{HEX16(r.value)}</td>
                    <td className="text-[0.7rem] text-[var(--text-faint)]">{r.value.toString(2).padStart(16, "0")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel
          title="Memory viewer"
          description={`${memSeg}:${memOffset} — 8 rows of 16 bytes, little-endian.`}
          actions={
            <div className="flex items-center gap-1.5">
              <select className="select w-auto" value={memSeg} onChange={(e) => setMemSeg(e.target.value as "DS")} aria-label="Segment">
                {(["CS", "DS", "SS", "ES"] as const).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <input
                className="input w-20 mono text-xs"
                value={memOffset}
                aria-label="Offset (hex)"
                onChange={(e) => setMemOffset(e.target.value)}
              />
            </div>
          }
          flat
        >
          <div className="max-h-56 overflow-auto">
            <table className="table text-[0.7rem]">
              <tbody>
                {memRows.map((row) => (
                  <tr key={row.offset}>
                    <td className="text-[var(--text-faint)]">{HEX16(row.offset)}</td>
                    <td className="tracking-tight">
                      {row.bytes.map((b, i) => (
                        <span
                          key={i}
                          style={{
                            color:
                              cpu.bus && cpu.bus.address === physical(cpu.regs[memSeg], row.offset + i)
                                ? cpu.bus.kind === "write"
                                  ? "var(--amber)"
                                  : "var(--accent-2)"
                                : undefined,
                          }}
                        >
                          {HEX8(b)}
                          {i === 7 ? "  " : " "}
                        </span>
                      ))}
                    </td>
                    <td className="text-[var(--text-faint)]">{row.ascii}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  );
}
