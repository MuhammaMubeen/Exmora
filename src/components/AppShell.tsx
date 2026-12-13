"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  Activity,
  Binary,
  CircuitBoard,
  Code2,
  Cpu,
  MemoryStick,
  Microchip,
  Moon,
  Settings2,
  Sun,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { usePrefs } from "@/components/Providers";

export const MODULES = [
  {
    id: "number",
    index: "01",
    href: "/lab/number",
    name: "Number System Laboratory",
    short: "Number Systems",
    icon: Binary,
    blurb:
      "Binary, decimal, octal and hexadecimal conversion, arithmetic with carry propagation, signed representations and bitwise operations — every step shown.",
  },
  {
    id: "logic",
    index: "02",
    href: "/lab/logic",
    name: "Digital Logic Gate Simulator",
    short: "Logic Gates",
    icon: CircuitBoard,
    blurb:
      "Seven fundamental gates, live switches, automatic truth tables and a drag-and-drop circuit builder with wire routing and signal propagation.",
  },
  {
    id: "alu",
    index: "03",
    href: "/lab/alu",
    name: "ALU & Arithmetic Circuits",
    short: "ALU",
    icon: Zap,
    blurb:
      "Half and full adders, half and full subtractors and a 4-bit ALU with carry, zero, sign and overflow flags derived from real gate-level logic.",
  },
  {
    id: "cpu",
    index: "04",
    href: "/lab/cpu",
    name: "CPU & Memory Architecture",
    short: "CPU Datapath",
    icon: Cpu,
    blurb:
      "Fetch → decode → execute over a simplified datapath: control unit, registers, ALU, memory and the address, data and control buses.",
  },
  {
    id: "assembly",
    index: "05",
    href: "/lab/assembly",
    name: "8086 Assembly Simulator",
    short: "8086 Assembly",
    icon: Microchip,
    blurb:
      "A real assembler and execution engine: registers, flags, segment:offset memory, stack, jumps, loops and calls — executed, not simulated on paper.",
  },
  {
    id: "memory",
    index: "06",
    href: "/lab/memory",
    name: "Memory & Data Representation",
    short: "Data & Memory",
    icon: MemoryStick,
    blurb:
      "Bytes, words, bit-level memory cells, ASCII, Unicode code points, UTF-8 byte sequences and little-endian versus big-endian ordering.",
  },
] as const;

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[color-mix(in_srgb,var(--accent)_60%,transparent)] bg-[var(--accent-soft)]">
        <span className="mono text-[0.78rem] font-black text-[var(--accent)]">BF</span>
      </span>
      {!compact && (
        <span className="leading-tight">
          <span className="block text-[0.92rem] font-extrabold tracking-[0.14em] text-[var(--text)]">BYTEFORGE</span>
          <span className="block text-[0.62rem] font-semibold tracking-[0.3em] text-[var(--accent)]">STUDIO</span>
        </span>
      )}
    </div>
  );
}

function ThemeToggle() {
  const { prefs, setPrefs, play } = usePrefs();
  const order = ["neon", "crt", "glass"] as const;
  const next = order[(order.indexOf(prefs.theme) + 1) % order.length];
  const Icon = prefs.theme === "crt" ? Sun : prefs.theme === "glass" ? Zap : Moon;
  return (
    <button
      type="button"
      className="btn btn-sm"
      title={`Theme: ${prefs.theme} (click to cycle)`}
      aria-label={`Cycle theme, current ${prefs.theme}`}
      onClick={() => {
        setPrefs({ theme: next });
        play("tap");
      }}
    >
      <Icon size={14} />
      <span className="hidden sm:inline">{prefs.theme}</span>
    </button>
  );
}

function SoundToggle() {
  const { prefs, toggleSound, play } = usePrefs();
  return (
    <button
      type="button"
      className="btn btn-sm"
      aria-pressed={prefs.sound}
      title="Toggle interface sound effects"
      onClick={() => {
        toggleSound();
        if (!prefs.sound) setTimeout(() => play("ok"), 40);
      }}
    >
      {prefs.sound ? <Volume2 size={14} /> : <VolumeX size={14} />}
      <span className="hidden md:inline">sound</span>
    </button>
  );
}

function MotionToggle() {
  const { prefs, setPrefs } = usePrefs();
  return (
    <button
      type="button"
      className="btn btn-sm"
      aria-pressed={prefs.reducedMotion}
      title="Toggle reduced motion"
      onClick={() => setPrefs({ reducedMotion: !prefs.reducedMotion })}
    >
      <Activity size={14} />
      <span className="hidden lg:inline">{prefs.reducedMotion ? "motion off" : "motion on"}</span>
    </button>
  );
}

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-1" aria-label="Laboratory modules">
      <Link
        href="/"
        onClick={onNavigate}
        className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold transition ${
          pathname === "/"
            ? "bg-[var(--accent-soft)] text-[var(--accent)]"
            : "text-[var(--text-dim)] hover:bg-[var(--panel-2)] hover:text-[var(--text)]"
        }`}
      >
        <Activity size={16} />
        Dashboard
      </Link>
      <div className="eyebrow mt-3 px-3">Modules</div>
      {MODULES.map((m) => {
        const active = pathname === m.href;
        const Icon = m.icon;
        return (
          <Link
            key={m.id}
            href={m.href}
            onClick={onNavigate}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold transition ${
              active
                ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                : "text-[var(--text-dim)] hover:bg-[var(--panel-2)] hover:text-[var(--text)]"
            }`}
          >
            <span className="mono text-[0.65rem] font-bold text-[var(--text-faint)]">{m.index}</span>
            <Icon size={16} />
            <span className="truncate">{m.short}</span>
          </Link>
        );
      })}
      <Link
        href="/settings"
        onClick={onNavigate}
        className={`mt-3 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold transition ${
          pathname === "/settings"
            ? "bg-[var(--accent-soft)] text-[var(--accent)]"
            : "text-[var(--text-dim)] hover:bg-[var(--panel-2)] hover:text-[var(--text)]"
        }`}
      >
        <Settings2 size={16} />
        Settings &amp; Data
      </Link>
    </nav>
  );
}

function useMedia(query: string) {
  const [match, setMatch] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return match;
}

export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const isDesktop = useMedia("(min-width: 1024px)");
  const pathname = usePathname();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key === "?" && (e.metaKey || e.ctrlKey) === false && !/input|textarea/i.test((e.target as HTMLElement)?.tagName ?? "")) {
        e.preventDefault();
        window.location.href = "/settings";
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="relative z-10 flex min-h-screen">
      {/* fixed rail */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 border-r border-[var(--line)] bg-[color-mix(in_srgb,var(--bg)_88%,transparent)] backdrop-blur-xl transition-transform lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-full flex-col p-4">
          <Link href="/" className="mb-6 block">
            <Logo />
          </Link>
          <div className="flex-1 overflow-y-auto">
            <SidebarNav onNavigate={() => setOpen(false)} />
          </div>
          <p className="mt-4 border-t border-[var(--line)] pt-3 text-[0.68rem] leading-relaxed text-[var(--text-faint)]">
            Local-only workspace. No login, no accounts — your work is stored in this browser.
          </p>
        </div>
      </aside>

      {open && (
        <div className="fixed inset-0 z-30 bg-black/60 lg:hidden" onClick={() => setOpen(false)} aria-hidden />
      )}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-[var(--line)] bg-[color-mix(in_srgb,var(--bg)_86%,transparent)] px-4 py-2.5 backdrop-blur-xl sm:px-6">
          <button type="button" className="btn btn-sm lg:hidden" onClick={() => setOpen((v) => !v)} aria-label="Toggle navigation">
            <span className="mono text-xs font-bold">☰</span>
          </button>
          <div className="hidden min-w-0 sm:block">
            <span className="eyebrow">Understand the digital world</span>
            <span className="mono ml-2 text-[0.72rem] text-[var(--accent)]">one bit at a time</span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <MotionToggle />
            <SoundToggle />
            <Link href="/settings" className="btn btn-sm" aria-label="Settings">
              <Settings2 size={14} />
            </Link>
          </div>
        </header>
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
        <footer className="border-t border-[var(--line)] px-4 py-4 text-[0.7rem] text-[var(--text-faint)] sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>BYTEFORGE STUDIO · Interactive Computer Organization &amp; 8086 Assembly Laboratory</span>
            <span className="flex items-center gap-3">
              <span className="mono">6 modules</span>
              <span className="flex items-center gap-1">
                <Code2 size={12} /> educational build
              </span>
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}
