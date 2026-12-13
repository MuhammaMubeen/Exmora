"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, CircuitBoard, FolderOpen, History, Terminal, Zap } from "lucide-react";
import { MODULES } from "@/components/AppShell";
import { getActivity, readCollection, type ActivityItem } from "@/lib/prefs";

const KIND_ICON: Record<string, typeof Terminal> = {
  number: Terminal,
  logic: CircuitBoard,
  alu: Zap,
  cpu: Zap,
  assembly: Terminal,
  memory: CircuitBoard,
};

function timeAgo(ts: number): string {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export default function DashboardPage() {
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [counts, setCounts] = useState({ programs: 0, circuits: 0, projects: 0 });

  useEffect(() => {
    setActivity(getActivity().slice(0, 8));
    setCounts({
      programs: readCollection("programs").length,
      circuits: readCollection("circuits").length,
      projects: readCollection("projects").length,
    });
  }, []);

  return (
    <div className="mx-auto max-w-[1400px]">
      {/* hero */}
      <section className="relative overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-6 sm:p-8">
        <img
          src="images/hero.jpg"
          alt=""
          aria-hidden
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
          className="pointer-events-none absolute inset-y-0 right-0 h-full w-full object-cover opacity-55 sm:w-3/5"
          style={{
            maskImage: "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.65) 38%, black 78%)",
            WebkitMaskImage: "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.65) 38%, black 78%)",
          }}
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{
            background:
              "radial-gradient(700px 240px at 12% 0%, color-mix(in srgb, var(--accent) 16%, transparent), transparent 70%), radial-gradient(600px 260px at 90% 10%, color-mix(in srgb, var(--accent-2) 12%, transparent), transparent 70%)",
          }}
        />
        <div className="relative">
          <div className="flex items-center gap-3">
            <span className="mono rounded-md border border-[var(--accent)] bg-[var(--accent-soft)] px-2 py-0.5 text-[0.68rem] font-bold text-[var(--accent)]">
              LAB
            </span>
            <span className="eyebrow">Interactive Computer Organization &amp; Assembly Language Laboratory</span>
          </div>
          <h1 className="h-display mt-3 text-[clamp(2rem,5vw,3.4rem)]">
            BYTEFORGE <span className="text-[var(--accent)]">STUDIO</span>
          </h1>
          <p className="mono mt-2 text-sm text-[var(--accent-2)]">Understand the Digital World. One Bit at a Time.</p>
          <p className="mt-4 max-w-3xl text-sm leading-relaxed text-[var(--text-dim)]">
            Six laboratory modules that show <span className="text-[var(--text)]">how</span> a result is produced, not only what it is: bit-by-bit
            arithmetic with carry propagation, gate-level circuits with automatic truth tables, ALU flags derived from real logic, a fetch–decode–
            execute datapath, a genuine 8086 assembler/execution engine, and byte-accurate data representation.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/lab/assembly" className="btn btn-primary">
              open the 8086 simulator <ArrowRight size={14} />
            </Link>
            <Link href="/lab/number" className="btn">
              start with number systems
            </Link>
            <Link href="/settings" className="btn">
              settings &amp; data
            </Link>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ["6", "working modules"],
              ["112", "automated tests"],
              ["40+", "8086 instructions"],
              ["0", "logins required"],
            ].map(([n, l]) => (
              <div key={l} className="panel-flat px-3 py-2.5">
                <div className="mono text-xl font-black text-[var(--accent)]">{n}</div>
                <div className="eyebrow mt-0.5">{l}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* modules */}
      <section className="mt-6">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <span className="eyebrow">Laboratory modules</span>
            <h2 className="h-display mt-1 text-xl">Choose a workspace</h2>
          </div>
          <span className="mono text-[0.7rem] text-[var(--text-faint)]">direct access · no account</span>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {MODULES.map((m) => {
            const Icon = m.icon;
            return (
              <Link
                key={m.id}
                href={m.href}
                className="group relative flex flex-col rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4 backdrop-blur transition duration-200 hover:-translate-y-0.5 hover:border-[var(--accent)] hover:shadow-[0_18px_40px_rgba(0,0,0,0.4)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-lg border border-[var(--line-strong)] bg-[var(--panel-2)] text-[var(--accent)] transition group-hover:border-[var(--accent)]">
                    <Icon size={18} />
                  </span>
                  <span className="mono text-[0.7rem] font-black text-[var(--text-faint)]">{m.index}</span>
                </div>
                <h3 className="mt-3 text-[0.95rem] font-bold leading-snug">{m.name}</h3>
                <p className="mt-1.5 flex-1 text-[0.78rem] leading-relaxed text-[var(--text-dim)]">{m.blurb}</p>
                <span className="mt-3 inline-flex items-center gap-1.5 text-[0.76rem] font-bold text-[var(--accent)]">
                  open module
                  <ArrowRight size={13} className="transition group-hover:translate-x-1" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* activity + saved */}
      <section className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="panel rounded-xl p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History size={15} className="text-[var(--accent)]" />
              <h2 className="text-sm font-bold">Recent activity</h2>
            </div>
            <span className="eyebrow">stored in this browser</span>
          </div>
          {activity.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[var(--line-strong)] px-4 py-6 text-center">
              <p className="text-sm font-semibold text-[var(--text-dim)]">No activity recorded yet</p>
              <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[var(--text-faint)]">
                Open any module and run a calculation, build a circuit or execute an assembly program — the steps you take appear here.
              </p>
            </div>
          ) : (
            <ul className="grid gap-1.5">
              {activity.map((a) => {
                const Icon = KIND_ICON[a.kind] ?? Terminal;
                return (
                  <li key={a.id} className="flex items-center gap-3 rounded-lg border border-[var(--line)] px-3 py-2">
                    <Icon size={14} className="shrink-0 text-[var(--accent)]" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.82rem] font-semibold">{a.label}</p>
                      <p className="mono truncate text-[0.7rem] text-[var(--text-faint)]">{a.detail}</p>
                    </div>
                    <span className="mono shrink-0 text-[0.66rem] text-[var(--text-faint)]">{timeAgo(a.at)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="panel rounded-xl p-4">
          <div className="mb-3 flex items-center gap-2">
            <FolderOpen size={15} className="text-[var(--accent-2)]" />
            <h2 className="text-sm font-bold">Saved work</h2>
          </div>
          <div className="grid gap-2">
            {[
              ["Assembly programs", counts.programs, "/lab/assembly"],
              ["Logic circuits", counts.circuits, "/lab/logic"],
              ["Projects", counts.projects, "/lab/cpu"],
            ].map(([label, count, href]) => (
              <Link
                key={label as string}
                href={href as string}
                className="flex items-center justify-between rounded-lg border border-[var(--line)] px-3 py-2.5 transition hover:border-[var(--accent)]"
              >
                <span className="text-[0.82rem] font-semibold text-[var(--text-dim)]">{label as string}</span>
                <span className="mono text-sm font-bold text-[var(--accent)]">{count as number}</span>
              </Link>
            ))}
          </div>
          <p className="mt-3 text-[0.72rem] leading-relaxed text-[var(--text-faint)]">
            Everything is kept in localStorage — no registration, no server-side profile. Export your data from{" "}
            <Link href="/settings" className="text-[var(--accent)] underline-offset-2 hover:underline">
              settings
            </Link>{" "}
            to back it up.
          </p>
        </div>
      </section>
    </div>
  );
}
