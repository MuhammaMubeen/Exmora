"use client";

import { useEffect, useState } from "react";
import { Download, Trash2, Upload } from "lucide-react";
import { Banner, PageHeader, Panel } from "@/components/ui";
import { usePrefs } from "@/components/Providers";
import { exportAll, importAll, THEME_OPTIONS, type ThemeId } from "@/lib/prefs";
import { INSTRUCTION_TABLE } from "@/lib/asm/assembler";

export default function SettingsPage() {
  const { prefs, setPrefs } = usePrefs();
  const [msg, setMsg] = useState<{ tone: "ok" | "error" | "info"; text: string } | null>(null);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!confirming) return;
    const t = setTimeout(() => setConfirming(false), 4000);
    return () => clearTimeout(t);
  }, [confirming]);

  const doExport = () => {
    const blob = new Blob([exportAll()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `byteforge-studio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg({ tone: "ok", text: "Backup downloaded." });
  };

  const doImport = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = importAll(String(reader.result));
      if (res.ok) {
        setMsg({ tone: "ok", text: `Imported ${res.count} section(s). Reload to see them.` });
      } else {
        setMsg({ tone: "error", text: res.error ?? "Import failed." });
      }
    };
    reader.readAsText(file);
  };

  const doClear = () => {
    if (!confirming) {
      setConfirming(true);
      setMsg({ tone: "info", text: "Press “Erase everything” again within 4 seconds to confirm." });
      return;
    }
    try {
      const keys: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k?.startsWith("byteforge:")) keys.push(k);
      }
      keys.forEach((k) => localStorage.removeItem(k));
      setMsg({ tone: "ok", text: `Removed ${keys.length} stored section(s).` });
    } catch {
      setMsg({ tone: "error", text: "Could not clear storage." });
    }
    setConfirming(false);
  };

  const mnemonicList = Object.keys(INSTRUCTION_TABLE);

  return (
    <div className="mx-auto max-w-[1200px]">
      <PageHeader index="—" title="Settings & Data" subtitle="Interface preferences, local data management and the documented behaviour of the laboratory engines." />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Theme" description="Three shipped themes — all ship the same layout and contrast rules.">
          <div className="grid gap-2 sm:grid-cols-3">
            {THEME_OPTIONS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setPrefs({ theme: t.id as ThemeId })}
                aria-pressed={prefs.theme === t.id}
                className="rounded-lg border p-3 text-left transition"
                style={{
                  borderColor: prefs.theme === t.id ? "var(--accent)" : "var(--line)",
                  background: prefs.theme === t.id ? "var(--accent-soft)" : "var(--panel-2)",
                }}
              >
                <div className="mono text-[0.78rem] font-bold">{t.name}</div>
                <div className="mt-1 text-[0.7rem] leading-snug text-[var(--text-faint)]">{t.blurb}</div>
                <div className="mt-2 flex gap-1">
                  <span className="h-3 w-3 rounded-full" style={{ background: "var(--accent)" }} />
                  <span className="h-3 w-3 rounded-full" style={{ background: "var(--accent-2)" }} />
                  <span className="h-3 w-3 rounded-full" style={{ background: "var(--bg)", border: "1px solid var(--line-strong)" }} />
                </div>
              </button>
            ))}
          </div>
        </Panel>

        <Panel title="Accessibility & feedback" description="Motion, sound and default simulation speed.">
          <div className="grid gap-2">
            <label className="flex items-center justify-between rounded-lg border border-[var(--line)] px-3 py-2.5">
              <span className="text-[0.84rem] font-semibold">Reduced motion</span>
              <input
                type="checkbox"
                checked={prefs.reducedMotion}
                onChange={(e) => setPrefs({ reducedMotion: e.target.checked })}
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </label>
            <label className="flex items-center justify-between rounded-lg border border-[var(--line)] px-3 py-2.5">
              <span className="text-[0.84rem] font-semibold">Interface sound effects</span>
              <input
                type="checkbox"
                checked={prefs.sound}
                onChange={(e) => setPrefs({ sound: e.target.checked })}
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </label>
            <div className="rounded-lg border border-[var(--line)] px-3 py-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[0.84rem] font-semibold">Default speed</span>
                <span className="mono text-[0.76rem] text-[var(--accent)]">{prefs.speed} ms/step</span>
              </div>
              <input
                type="range"
                min={80}
                max={1200}
                step={40}
                value={prefs.speed}
                onChange={(e) => setPrefs({ speed: Number(e.target.value) })}
                className="mt-2 w-full"
                aria-label="Default speed"
              />
            </div>
          </div>
        </Panel>

        <Panel title="Your data" description="BYTEFORGE has no accounts and no server-side profile. Everything below lives in this browser.">
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-sm btn-primary" onClick={doExport}>
              <Download size={13} /> export backup
            </button>
            <label className="btn btn-sm cursor-pointer">
              <Upload size={13} /> import backup
              <input
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    if (f.size > 2 * 1024 * 1024) setMsg({ tone: "error", text: "File too large (2 MB limit)." });
                    else doImport(f);
                  }
                  e.currentTarget.value = "";
                }}
              />
            </label>
            <button type="button" className="btn btn-sm btn-danger" onClick={doClear}>
              <Trash2 size={13} /> {confirming ? "confirm erase" : "erase everything"}
            </button>
          </div>
          {msg && (
            <div className="mt-3">
              <Banner tone={msg.tone === "info" ? "info" : msg.tone}>{msg.text}</Banner>
            </div>
          )}
          <p className="mt-3 text-[0.74rem] leading-relaxed text-[var(--text-faint)]">
            Stored keys: <span className="mono">byteforge:prefs</span>, <span className="mono">byteforge:activity</span>,{" "}
            <span className="mono">byteforge:programs</span>, <span className="mono">byteforge:circuits</span>.
          </p>
        </Panel>

        <Panel title="Keyboard shortcuts" description="Available in the assembly workspace and globally.">
          <dl className="grid gap-0">
            {[
              ["Ctrl + Enter", "Assemble the source"],
              ["F5", "Run / pause execution"],
              ["F6", "Pause execution"],
              ["F10", "Execute one instruction"],
              ["F8", "Reset the CPU"],
              ["Esc", "Cancel wiring / close menus"],
              ["Del", "Delete the selected circuit node"],
              ["?", "Open these settings"],
            ].map(([k, v]) => (
              <div className="kv" key={k}>
                <dt className="mono text-[var(--accent)]">{k}</dt>
                <dd className="font-sans text-[var(--text-dim)]">{v}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>

      <Panel
        className="mt-4"
        title="Engine documentation — what is and is not implemented"
        description="Stated explicitly so nothing in the interface over-promises."
      >
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <div className="eyebrow mb-2">8086 instructions implemented &amp; tested</div>
            <p className="mono text-[0.74rem] leading-relaxed text-[var(--text-dim)]">{mnemonicList.join(" · ")}</p>
          </div>
          <div className="grid gap-2">
            <div>
              <div className="eyebrow mb-1">Documented model</div>
              <p className="text-[0.78rem] leading-relaxed text-[var(--text-dim)]">
                Single-segment (.COM style) model: CS = DS = SS = ES = 1000h, IP starts at 0100h, physical address = (segment × 16) + offset
                truncated to 20 bits, 1 MiB of memory, little-endian words, stack growing down from FFFEh. Instruction byte sizes are an
                educational approximation of the real encodings — labels and jumps remain internally consistent.
              </p>
            </div>
            <div>
              <div className="eyebrow mb-1">Not implemented (reported as errors)</div>
              <p className="text-[0.78rem] leading-relaxed text-[var(--text-dim)]">
                Prefixes (REP/LOCK), string instructions (MOVSB/LODS…), indirect near/far jumps through memory beyond the documented forms,
                INT 21h services other than 02h / 09h / 4Ch, floating point, and mode switching. Unsupported syntax produces an assembly error
                with a line number instead of being silently ignored.
              </p>
            </div>
            <div>
              <div className="eyebrow mb-1">Determinism</div>
              <p className="text-[0.78rem] leading-relaxed text-[var(--text-dim)]">
                Every number, circuit, ALU flag, subnet-free networking-free calculation (there is no networking module in this build) and CPU
                state is produced by the pure engines in <span className="mono">src/lib</span> and covered by 112 automated tests.
              </p>
            </div>
          </div>
        </div>
      </Panel>
    </div>
  );
}
