"use client";

import { useState } from "react";
import { PageHeader, Seg } from "@/components/ui";
import { GatePlayground } from "@/modules/logic-gates/GatePlayground";
import { CircuitBuilder } from "@/modules/logic-gates/CircuitBuilder";
import { logActivity } from "@/lib/prefs";

type Tab = "gates" | "builder";

export default function LogicPage() {
  const [tab, setTab] = useState<Tab>("gates");
  const log = (label: string, detail: string) => logActivity("logic", label, detail);

  return (
    <div className="mx-auto max-w-[1500px]">
      <PageHeader
        index="02"
        title="Digital Logic Gate Simulator"
        subtitle="Seven fundamental gates with live switches and complete truth tables, plus a drag-and-drop circuit builder that evaluates real netlists and flags structural errors."
      >
        <Seg
          ariaLabel="Workspace section"
          value={tab}
          onChange={setTab}
          options={[
            { value: "gates", label: "Gates & truth tables" },
            { value: "builder", label: "Circuit builder" },
          ]}
        />
      </PageHeader>

      {tab === "gates" ? <GatePlayground log={log} /> : <CircuitBuilder log={log} />}
    </div>
  );
}
