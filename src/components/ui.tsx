"use client";

import type { ReactNode } from "react";

/* ---------- shared layout primitives for the whole lab ---------- */

export function Panel({
  children,
  className = "",
  title,
  description,
  actions,
  flat = false,
}: {
  children: ReactNode;
  className?: string;
  title?: string;
  description?: string;
  actions?: ReactNode;
  flat?: boolean;
}) {
  return (
    <section className={`${flat ? "panel-flat" : "panel"} p-4 sm:p-5 ${className}`}>
      {(title || actions) && (
        <header className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h2 className="text-sm font-bold tracking-wide text-[var(--text)]">{title}</h2>}
            {description && <p className="mt-1 text-xs leading-relaxed text-[var(--text-dim)]">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Field({
  label,
  hint,
  children,
  htmlFor,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  htmlFor?: string;
}) {
  return (
    <div>
      <label className="label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-[0.72rem] leading-snug text-[var(--text-faint)]">{hint}</p>}
    </div>
  );
}

export function Seg<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  ariaLabel: string;
}) {
  return (
    <div className="seg" role="group" aria-label={ariaLabel}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Bit({ v, tone = "normal" }: { v: 0 | 1; tone?: "normal" | "carry" | "muted" }) {
  const cls = tone === "carry" ? "bit carry" : v === 1 ? "bit on" : "bit";
  return <span className={cls}>{v}</span>;
}

export function Bits({
  value,
  width,
  label,
  tone,
  msbFirst = true,
}: {
  value: number | bigint;
  width: number;
  label?: string;
  tone?: (i: number) => "normal" | "carry" | "muted";
  msbFirst?: boolean;
}) {
  const bits: (0 | 1)[] = [];
  const big = typeof value === "bigint" ? value : BigInt(Math.trunc(value));
  for (let i = 0; i < width; i++) bits.push(Number((big >> BigInt(width - 1 - i)) & BigInt(1)) as 0 | 1);
  const ordered = msbFirst ? bits : [...bits].reverse();
  return (
    <div className="flex flex-col gap-1.5">
      {label && <span className="eyebrow">{label}</span>}
      <div className="flex flex-wrap gap-1" role="img" aria-label={`${label ?? "bits"}: ${ordered.join("")}`}>
        {ordered.map((b, idx) => (
          <Bit key={idx} v={b} tone={tone ? tone(idx) : "normal"} />
        ))}
      </div>
    </div>
  );
}

export function Banner({
  tone = "info",
  children,
}: {
  tone?: "info" | "ok" | "error" | "warn";
  children: ReactNode;
}) {
  const styles: Record<string, string> = {
    info: "border-[var(--line-strong)] text-[var(--text-dim)]",
    ok: "border-[color-mix(in_srgb,var(--accent-2)_55%,transparent)] text-[var(--accent-2)]",
    error: "border-[color-mix(in_srgb,var(--danger)_55%,transparent)] text-[var(--danger)]",
    warn: "border-[color-mix(in_srgb,var(--amber)_55%,transparent)] text-[var(--amber)]",
  };
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-lg border bg-[color-mix(in_srgb,var(--bg)_60%,transparent)] px-3 py-2 text-xs leading-relaxed ${styles[tone]}`}
    >
      {children}
    </div>
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-lg border border-dashed border-[var(--line-strong)] px-4 py-6 text-center">
      <p className="text-sm font-semibold text-[var(--text-dim)]">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[var(--text-faint)]">{body}</p>
    </div>
  );
}

export function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: "accent" | "green" | "amber" }) {
  const color =
    tone === "accent" ? "text-[var(--accent)]" : tone === "green" ? "text-[var(--accent-2)]" : tone === "amber" ? "text-[var(--amber)]" : "text-[var(--text)]";
  return (
    <div className="panel-flat px-3 py-2.5">
      <div className="eyebrow">{label}</div>
      <div className={`mono mt-1 text-lg font-bold ${color}`}>{value}</div>
    </div>
  );
}

export function PageHeader({
  index,
  title,
  subtitle,
  children,
}: {
  index: string;
  title: string;
  subtitle: string;
  children?: ReactNode;
}) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="flex items-center gap-3">
          <span className="mono rounded-md border border-[var(--line-strong)] px-2 py-0.5 text-[0.7rem] font-bold text-[var(--accent)]">
            {index}
          </span>
          <span className="eyebrow">Module workspace</span>
        </div>
        <h1 className="h-display mt-2 text-[clamp(1.5rem,3vw,2.1rem)]">{title}</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--text-dim)]">{subtitle}</p>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}
