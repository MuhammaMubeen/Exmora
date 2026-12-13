"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Pause, Play, RotateCcw, SkipForward, StepForward } from "lucide-react";
import { Banner, Panel, Seg, Stat } from "@/components/ui";
import { assemble } from "@/lib/asm/assembler";
import { createCpu, loadUnit, physical } from "@/lib/asm/cpu";
import { step } from "@/lib/asm/exec";
import { EXAMPLES } from "@/lib/asm/examples";
import type { CpuState, Unit } from "@/lib/asm/types";

const PHASES = ["fetch", "decode", "execute"] as const;
type Phase = (typeof PHASES)[number];

const PROGRAM_IDS = ["loop", "callret", "array", "largest"];

const HEX = (v: number) => v.toString(16).toUpperCase().padStart(4, "0");
const HEX8 = (v: number) => v.toString(16).toUpperCase().padStart(2, "0");

const PHASE_INFO: Record<Phase, { title: string; body: string; bus: string }> = {
  fetch: {
    title: "FETCH",
    body: "The control unit places CS:IP on the address bus, asserts MEM_READ on the control bus, and the memory returns the opcode bytes which are latched into the Instruction Register. The Program Counter is advanced past the instruction.",
    bus: "address bus → memory, control: READ",
  },
  decode: {
    title: "DECODE",
    body: "The Control Unit decodes the opcode in the IR, decides which operands are needed, computes any effective address and emits control signals for the register file, the ALU and the buses.",
    bus: "internal: control signals",
  },
  execute: {
    title: "EXECUTE",
    body: "The ALU or the register file performs the operation. Results travel back over the data bus into a register or memory; status flags are updated and the new IP becomes the next fetch address.",
    bus: "data bus ← ALU / registers",
  },
};

export function CpuLab({ log }: { log: (label: string, detail: string) => void }) {
  const [exampleId, setExampleId] = useState("loop");
  const example = EXAMPLES.find((e) => e.id === exampleId) ?? EXAMPLES[0];

  const unitRef = useRef<Unit>(assemble(example.source));
  const cpuRef = useRef<CpuState>(createCpu());
  const [, tick] = useReducer((x: number) => x + 1, 0);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [cycles, setCycles] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(500);
  const [history, setHistory] = useState<{ cycle: number; phase: Phase; text: string }[]>([]);

  const load = useCallback(
    (id: string) => {
      const ex = EXAMPLES.find((e) => e.id === id) ?? EXAMPLES[0];
      const unit = assemble(ex.source);
      unitRef.current = unit;
      const cpu = createCpu();
      loadUnit(cpu, unit);
      cpuRef.current = cpu;
      setPhaseIdx(0);
      setCycles(0);
      setHistory([]);
      setPlaying(false);
      tick();
      log("CPU", `Loaded datapath program: ${ex.title}`);
    },
    [log]
  );

  useEffect(() => {
    load(exampleId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exampleId]);

  const phase = PHASES[phaseIdx];
  const cpu = cpuRef.current;
  const unit = unitRef.current;

  const advance = useCallback(() => {
    const currentUnit = unitRef.current;
    const currentCpu = cpuRef.current;
    const nextIdx = (phaseIdx + 1) % 3;

    if (phaseIdx === 2) {
      // completing EXECUTE really executes the instruction
      const res = step(currentCpu, currentUnit);
      if (res.status !== "ok") setPlaying(false);
      setCycles((c) => c + 1);
      setHistory((h) =>
        [
          { cycle: cycles + 1, phase: "execute" as Phase, text: currentCpu.history[currentCpu.history.length - 1]?.text ?? "—" },
          ...h,
        ].slice(0, 10)
      );
    } else {
      setHistory((h) =>
        [{ cycle: cycles, phase: PHASES[phaseIdx], text: currentUnit.instructions.find((i) => i.addr === currentCpu.ip)?.text ?? "—" }, ...h].slice(0, 10)
      );
    }
    setPhaseIdx(nextIdx);
    tick();
  }, [phaseIdx, cycles]);

  const stepInstruction = useCallback(() => {
    for (let i = 0; i < 3; i++) advance();
  }, [advance]);

  const reset = useCallback(() => load(exampleId), [load, exampleId]);

  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(advance, speed);
    return () => clearTimeout(id);
  }, [playing, speed, advance]);

  const currentInsn = unit.instructions.find((i) => i.addr === cpu.ip);
  const busAddress = physical(cpu.regs.CS, cpu.ip);

  const active = useMemo(
    () => ({
      memory: phase === "fetch",
      pc: phase === "fetch",
      ir: phase === "fetch" || phase === "decode",
      control: true,
      registers: phase === "execute",
      alu: phase === "execute",
      dataBus: phase === "execute",
      addrBus: phase === "fetch",
      ctrlBus: phase !== "decode",
    }),
    [phase]
  );

  const blockStyle = (on: boolean, color = "var(--accent)") => ({
    borderColor: on ? color : "var(--line)",
    background: on ? "color-mix(in srgb, " + color + " 12%, var(--panel-solid))" : "var(--panel-solid)",
    boxShadow: on ? `0 0 18px color-mix(in srgb, ${color} 35%, transparent)` : "none",
  });

  return (
    <div className="mx-auto max-w-[1500px]">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <span className="mono rounded-md border border-[var(--line-strong)] px-2 py-0.5 text-[0.7rem] font-bold text-[var(--accent)]">04</span>
            <span className="eyebrow">Module workspace</span>
          </div>
          <h1 className="h-display mt-2 text-[clamp(1.5rem,3vw,2.1rem)]">CPU &amp; Memory Architecture</h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--text-dim)]">
            A simplified educational datapath driven by the same 8086 engine as module 05. Step through fetch → decode → execute and watch the
            buses, control unit, registers, ALU and memory light up as the state actually changes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select className="select w-auto" value={exampleId} onChange={(e) => setExampleId(e.target.value)} aria-label="Program">
            {PROGRAM_IDS.map((id) => {
              const ex = EXAMPLES.find((e) => e.id === id);
              return ex ? (
                <option key={id} value={id}>
                  {ex.title}
                </option>
              ) : null;
            })}
          </select>
          <button type="button" className="btn btn-sm btn-primary" onClick={advance}>
            <StepForward size={13} /> next phase
          </button>
          <button type="button" className="btn btn-sm btn-accent2" onClick={stepInstruction}>
            <SkipForward size={13} /> full instruction
          </button>
          <button type="button" className="btn btn-sm" onClick={() => setPlaying((p) => !p)}>
            {playing ? <Pause size={13} /> : <Play size={13} />} {playing ? "pause" : "play"}
          </button>
          <button type="button" className="btn btn-sm" onClick={reset}>
            <RotateCcw size={13} /> reset
          </button>
        </div>
      </header>

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {PHASES.map((p, i) => (
          <button
            key={p}
            type="button"
            onClick={() => setPhaseIdx(i)}
            aria-pressed={phaseIdx === i}
            className="rounded-lg border px-3 py-2.5 text-left transition"
            style={{
              borderColor: phaseIdx === i ? "var(--accent)" : "var(--line)",
              background: phaseIdx === i ? "var(--accent-soft)" : "var(--panel)",
            }}
          >
            <div className="flex items-center justify-between">
              <span className="eyebrow" style={{ color: phaseIdx === i ? "var(--accent)" : undefined }}>
                phase {i + 1}
              </span>
              <span className="mono text-sm font-black" style={{ color: phaseIdx === i ? "var(--accent)" : "var(--text-faint)" }}>
                {p.toUpperCase()}
              </span>
            </div>
            <p className="mt-1.5 text-[0.72rem] leading-snug text-[var(--text-dim)]">{PHASE_INFO[p].body.slice(0, 96)}…</p>
          </button>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_330px]">
        <div className="grid content-start gap-4">
          <Panel
            title="Datapath"
            description={PHASE_INFO[phase].body}
            actions={
              <span className="chip">
                cycle {cycles} · {phase}
              </span>
            }
          >
            <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-stretch">
              {/* left column: PC, IR, registers */}
              <div className="grid gap-2">
                <div className="rounded-lg border px-3 py-2 transition" style={blockStyle(active.pc)}>
                  <div className="eyebrow">program counter</div>
                  <div className="mono mt-1 text-lg font-bold text-[var(--text)]">IP = {HEX(cpu.ip)}</div>
                  <div className="mono text-[0.68rem] text-[var(--text-faint)]">CS:IP → phys {HEX(busAddress >> 4)}:{HEX(busAddress & 0xf)}</div>
                </div>
                <div className="rounded-lg border px-3 py-2 transition" style={blockStyle(active.ir, "var(--amber)")}>
                  <div className="eyebrow">instruction register</div>
                  <div className="mono mt-1 text-[0.82rem] font-bold text-[var(--amber)]">
                    {phase === "fetch" ? "loading opcode…" : currentInsn?.text ?? "—"}
                  </div>
                  <div className="mono text-[0.68rem] text-[var(--text-faint)]">decoded: {currentInsn?.mnemonic.toUpperCase() ?? "—"}</div>
                </div>
                <div className="rounded-lg border px-3 py-2 transition" style={blockStyle(active.registers, "var(--accent-2)")}>
                  <div className="eyebrow">register file</div>
                  <div className="mono mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[0.74rem] text-[var(--text-dim)]">
                    {(["AX", "BX", "CX", "DX", "SP", "SI"] as const).map((r) => (
                      <span key={r}>
                        {r} <span className="text-[var(--text)]">{HEX(cpu.regs[r])}</span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* middle: buses + control unit + ALU */}
              <div className="grid min-w-[220px] gap-2">
                <div className="rounded-lg border px-3 py-2 text-center transition" style={blockStyle(active.control, "var(--amber)")}>
                  <div className="eyebrow">control unit</div>
                  <div className="mono mt-1 text-[0.74rem] text-[var(--text-dim)]">
                    {phase === "fetch" ? "MEM_READ, IR_LOAD" : phase === "decode" ? "DECODE, EA_CALC" : "ALU_OP, REG_WRITE"}
                  </div>
                </div>
                <div className="grid place-items-center gap-1 py-1">
                  <div className="h-1 w-full rounded" style={{ background: active.addrBus ? "var(--amber)" : "var(--line)" }} />
                  <span className="mono text-[0.62rem]" style={{ color: active.addrBus ? "var(--amber)" : "var(--text-faint)" }}>
                    ADDRESS BUS (20-bit) {HEX(busAddress >> 4)}:{HEX(busAddress & 0xf)}
                  </span>
                  <div className="h-1 w-full rounded" style={{ background: active.dataBus ? "var(--accent-2)" : "var(--line)" }} />
                  <span className="mono text-[0.62rem]" style={{ color: active.dataBus ? "var(--accent-2)" : "var(--text-faint)" }}>
                    DATA BUS {cpu.bus ? HEX8(cpu.bus.value) : "—"} {cpu.bus ? (cpu.bus.kind === "write" ? "WRITE" : "READ") : ""}
                  </span>
                  <div className="h-1 w-full rounded" style={{ background: active.ctrlBus ? "var(--accent)" : "var(--line)" }} />
                  <span className="mono text-[0.62rem]" style={{ color: active.ctrlBus ? "var(--accent)" : "var(--text-faint)" }}>
                    CONTROL BUS {phase === "fetch" ? "IOR/MEMR" : phase === "execute" ? "MEMW/ALU" : "DECODE"}
                  </span>
                </div>
                <div className="rounded-lg border px-3 py-2 text-center transition" style={blockStyle(active.alu, "var(--accent-2)")}>
                  <div className="eyebrow">ALU</div>
                  <div className="mono mt-1 text-[0.74rem] text-[var(--text-dim)]">
                    {phase === "execute" ? `F = ${currentInsn?.mnemonic.toUpperCase() ?? ""} → flags ZF=${cpu.flags.ZF} CF=${cpu.flags.CF}` : "idle"}
                  </div>
                </div>
              </div>

              {/* right: memory */}
              <div className="rounded-lg border px-3 py-2 transition" style={blockStyle(active.memory, "var(--accent)")}>
                <div className="flex items-center justify-between">
                  <span className="eyebrow">main memory</span>
                  <span className="mono text-[0.66rem] text-[var(--text-faint)]">1 MiB</span>
                </div>
                <div className="mt-2 grid gap-1">
                  {unit.instructions.slice(0, 7).map((ins) => {
                    const isNext = ins.addr === cpu.ip;
                    const executed = cpu.history.some((h) => h.line === ins.line);
                    return (
                      <div
                        key={ins.addr}
                        className="mono flex items-center justify-between rounded px-2 py-1 text-[0.7rem]"
                        style={{
                          background: isNext ? "var(--accent-soft)" : executed ? "color-mix(in srgb, var(--accent-2) 8%, transparent)" : "transparent",
                          border: `1px solid ${isNext ? "var(--accent)" : "var(--line)"}`,
                          color: isNext ? "var(--accent)" : "var(--text-dim)",
                        }}
                      >
                        <span>{HEX(ins.addr)}</span>
                        <span className="truncate pl-2">{ins.text}</span>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Stat label="stack ptr" value={HEX(cpu.regs.SP)} />
                  <Stat label="steps" value={cpu.steps} tone="green" />
                </div>
              </div>
            </div>
          </Panel>

          <Panel title="Phase log" description="Most recent bus and control activity, newest first." flat>
            {history.length === 0 ? (
              <p className="text-[0.76rem] text-[var(--text-faint)]">Press “next phase” to begin the fetch–decode–execute cycle.</p>
            ) : (
              <div className="grid gap-1">
                {history.map((h, i) => (
                  <div key={i} className="mono flex items-center gap-3 rounded border border-[var(--line)] px-2 py-1 text-[0.72rem]">
                    <span className="text-[var(--text-faint)]">#{h.cycle}</span>
                    <span
                      className="rounded px-1.5 py-0.5 text-[0.64rem] font-bold"
                      style={{
                        background: h.phase === "fetch" ? "var(--accent-soft)" : h.phase === "decode" ? "color-mix(in srgb,var(--amber) 16%, transparent)" : "var(--accent-2-soft)",
                        color: h.phase === "fetch" ? "var(--accent)" : h.phase === "decode" ? "var(--amber)" : "var(--accent-2)",
                      }}
                    >
                      {h.phase.toUpperCase()}
                    </span>
                    <span className="truncate text-[var(--text-dim)]">{h.text}</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>

        <div className="grid content-start gap-4">
          <Panel title="Phase detail" description={PHASE_INFO[phase].bus} flat>
            <p className="text-[0.78rem] leading-relaxed text-[var(--text-dim)]">{PHASE_INFO[phase].body}</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <Stat label="cycle" value={cycles} />
              <Stat label="phase" value={phase.toUpperCase()} tone="accent" />
              <Stat label="speed" value={`${speed}ms`} />
            </div>
            <label className="mt-3 flex items-center gap-2 text-[0.7rem] text-[var(--text-faint)]">
              cycle speed
              <input type="range" min={120} max={1400} step={40} value={1600 - speed} onChange={(e) => setSpeed(1600 - Number(e.target.value))} aria-label="Cycle speed" />
            </label>
          </Panel>

          <Panel title="Flags" flat>
            <div className="grid grid-cols-4 gap-1.5">
              {(["CF", "ZF", "SF", "OF", "PF", "AF", "IF", "DF"] as const).map((f) => (
                <span
                  key={f}
                  className="mono rounded border px-1.5 py-1 text-center text-[0.68rem] font-bold"
                  style={{
                    borderColor: cpu.flags[f] ? "var(--accent)" : "var(--line)",
                    color: cpu.flags[f] ? "var(--accent)" : "var(--text-faint)",
                    background: cpu.flags[f] ? "var(--accent-soft)" : "transparent",
                  }}
                >
                  {f}
                  <span className="ml-1">{cpu.flags[f]}</span>
                </span>
              ))}
            </div>
          </Panel>

          <Panel title="Memory (DS:0100h)" description="First 64 bytes of the data segment, hex + ASCII." flat>
            <div className="mono overflow-x-auto text-[0.66rem] leading-relaxed">
              {Array.from({ length: 4 }).map((_, r) => {
                const offset = 0x100 + r * 16;
                const bytes = Array.from({ length: 16 }, (_, c) => cpu.memory[physical(cpu.regs.DS, offset + c)]);
                return (
                  <div key={offset} className="flex gap-2 whitespace-nowrap">
                    <span className="text-[var(--text-faint)]">{HEX(offset)}</span>
                    <span className="text-[var(--text-dim)]">{bytes.map(HEX8).join(" ")}</span>
                    <span className="text-[var(--accent-2)]">{bytes.map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : ".")).join("")}</span>
                  </div>
                );
              })}
            </div>
          </Panel>

          <Panel title="Program" description={example.expected} flat>
            <pre className="mono max-h-52 overflow-auto whitespace-pre-wrap text-[0.7rem] leading-relaxed text-[var(--text-dim)]">{example.source}</pre>
          </Panel>

          {cpu.error && <Banner tone="error">{cpu.error}</Banner>}
          {!cpu.error && cpu.halted && <Banner tone="warn">Program halted after {cpu.steps} executed instructions.</Banner>}
        </div>
      </div>
    </div>
  );
}
