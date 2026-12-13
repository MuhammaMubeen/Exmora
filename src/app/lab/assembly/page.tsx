"use client";

import { PageHeader } from "@/components/ui";
import { AssemblyWorkbench } from "@/modules/assembly-simulator/AssemblyWorkbench";
import { logActivity } from "@/lib/prefs";

export default function AssemblyPage() {
  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        index="05"
        title="8086 Assembly Simulator"
        subtitle="A real two-pass assembler and execution engine: registers, flags, segment:offset memory, stack and interrupts are all updated by executed instructions — never by precomputed answers."
      >
        <span className="chip">40+ instructions</span>
        <span className="chip">F5 run · F10 step</span>
      </PageHeader>

      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Model", "Single-segment .COM style: CS=DS=SS=ES=1000h, IP starts at 0100h"],
          ["Addressing", "physical = (segment × 16) + offset, 1 MiB, little-endian"],
          ["Safety", "Run stops at 200 000 steps so an infinite loop cannot freeze the tab"],
          ["Interrupts", "INT 20h, INT 21h services 02h / 09h / 4Ch — others report an error"],
        ].map(([k, v]) => (
          <div key={k} className="panel-flat px-3 py-2.5">
            <div className="eyebrow">{k}</div>
            <p className="mt-1 text-[0.76rem] leading-snug text-[var(--text-dim)]">{v}</p>
          </div>
        ))}
      </div>

      <AssemblyWorkbench log={(label, detail) => logActivity("assembly", label, detail)} />
    </div>
  );
}
