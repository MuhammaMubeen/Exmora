"use client";

import { useState } from "react";
import { PageHeader, Panel, Seg } from "@/components/ui";
import { ConvertPanel } from "@/modules/number-system/ConvertPanel";
import { ArithmeticPanel } from "@/modules/number-system/ArithmeticPanel";
import { SignedPanel } from "@/modules/number-system/SignedPanel";
import { logActivity } from "@/lib/prefs";

type Tab = "convert" | "arithmetic" | "signed";

export default function NumberLabPage() {
  const [tab, setTab] = useState<Tab>("convert");

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader
        index="01"
        title="Number System Laboratory"
        subtitle="Conversion, arithmetic, signed encodings and bitwise operations across binary, octal, decimal and hexadecimal — with the full intermediate calculation exposed."
      >
        <Seg
          ariaLabel="Workspace section"
          value={tab}
          onChange={(t) => setTab(t)}
          options={[
            { value: "convert", label: "Convert" },
            { value: "arithmetic", label: "Arithmetic" },
            { value: "signed", label: "Signed & bits" },
          ]}
        />
      </PageHeader>

      {tab === "convert" && <ConvertPanel />}
      {tab === "arithmetic" && (
        <ArithmeticPanel
          log={(label, detail) => logActivity("number", label, detail)}
        />
      )}
      {tab === "signed" && <SignedPanel />}

      <Panel className="mt-4" title="Reference example — 101₂ + 011₂" description="The canonical worked example used throughout the laboratory documentation." flat>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="panel-flat px-3 py-3">
            <div className="eyebrow">bit-by-bit</div>
            <p className="mono mt-2 text-xs leading-relaxed text-[var(--text-dim)]">
              1+1=10 → 0 carry 1
              <br />
              0+1+1=10 → 0 carry 1
              <br />
              1+0+1=10 → 0 carry 1
              <br />
              carry → 1
            </p>
          </div>
          <div className="panel-flat px-3 py-3">
            <div className="eyebrow">binary result</div>
            <p className="mono mt-2 text-2xl font-bold text-[var(--accent)]">1000₂</p>
          </div>
          <div className="panel-flat px-3 py-3">
            <div className="eyebrow">other bases</div>
            <p className="mono mt-2 text-sm leading-relaxed text-[var(--text)]">
              8₁₀ · 10₈ · 8₁₆
            </p>
          </div>
          <div className="panel-flat px-3 py-3">
            <div className="eyebrow">gate level</div>
            <p className="mono mt-2 text-xs leading-relaxed text-[var(--text-dim)]">
              sum = A⊕B⊕Cᵢₙ
              <br />
              carry = A·B + Cᵢₙ·(A⊕B)
            </p>
          </div>
        </div>
      </Panel>
    </div>
  );
}
