"use client";

import { useMemo, useState } from "react";
import { Banner, Field, Panel, Seg, Stat } from "@/components/ui";
import {
  asciiTable,
  buildMemoryGrid,
  decodeUtf8,
  encodeUtf8,
  endianView,
  inspectText,
  toBinary,
  toHex,
} from "@/lib/memory/encoding";
import { logActivity } from "@/lib/prefs";

type Tab = "text" | "bytes" | "ascii";

export function MemoryLab() {
  const [tab, setTab] = useState<Tab>("text");
  const [text, setText] = useState("ByteForge बाइनरी");
  const [value, setValue] = useState("0x1F4");
  const [width, setWidth] = useState<8 | 16 | 32>(16);
  const [byteText, setByteText] = useState("42 79 74 65 C3 A9");
  const [asciiSel, setAsciiSel] = useState(65);

  const info = useMemo(() => inspectText(text), [text]);
  const totalBytes = info.reduce((n, c) => n + c.bytes, 0);
  const utf8Bytes = useMemo(() => encodeUtf8(text), [text]);
  const grid = useMemo(() => buildMemoryGrid(utf8Bytes, 0, 16, Math.max(2, Math.ceil(utf8Bytes.length / 16) || 2)), [utf8Bytes]);

  const numeric = useMemo(() => {
    const t = value.trim();
    if (/^0x[0-9a-f]+$/i.test(t)) return parseInt(t.slice(2), 16);
    if (/^[0-9]+$/.test(t)) return parseInt(t, 10);
    if (/^[01]+b$/i.test(t)) return parseInt(t.slice(0, -1), 2);
    if (/^[0-9a-f]+h$/i.test(t)) return parseInt(t.slice(0, -1), 16);
    return NaN;
  }, [value]);

  const endian = Number.isFinite(numeric) ? endianView(numeric >>> 0, width) : null;

  const parsedBytes = useMemo(
    () =>
      byteText
        .split(/[\s,]+/)
        .filter(Boolean)
        .map((t) => (t.startsWith("0x") || t.startsWith("0X") ? parseInt(t, 16) : /^[0-9a-f]{2}$/i.test(t) ? parseInt(t, 16) : NaN)),
    [byteText]
  );
  const decode = useMemo(
    () => (parsedBytes.every((b) => Number.isFinite(b)) ? decodeUtf8(parsedBytes) : { ok: false, text: "", sequence: [], errors: ["Use hex byte pairs such as 48 65 6C 6C 6F."], codePoints: [] }),
    [parsedBytes]
  );

  const asciiRows = useMemo(() => asciiTable(), []);

  return (
    <div className="mx-auto max-w-[1500px]">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <span className="mono rounded-md border border-[var(--line-strong)] px-2 py-0.5 text-[0.7rem] font-bold text-[var(--accent)]">06</span>
            <span className="eyebrow">Module workspace</span>
          </div>
          <h1 className="h-display mt-2 text-[clamp(1.5rem,3vw,2.1rem)]">Memory &amp; Data Representation</h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--text-dim)]">
            How characters and numbers actually occupy bytes: ASCII, Unicode code points, UTF-8 byte sequences, bit-level cells and
            little-endian versus big-endian ordering — the same model the assembly simulator stores data in.
          </p>
        </div>
        <Seg
          ariaLabel="Memory studio section"
          value={tab}
          onChange={setTab}
          options={[
            { value: "text", label: "Text & encoding" },
            { value: "bytes", label: "Bytes & endianness" },
            { value: "ascii", label: "ASCII table" },
          ]}
        />
      </header>

      {tab === "text" && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
          <Panel title="Text input" description="Type any characters — including non-ASCII — to see how each one is stored.">
            <Field label="String" htmlFor="mem-text">
              <textarea
                id="mem-text"
                className="textarea min-h-[110px]"
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  logActivity("memory", "Text encoded", `${e.target.value.length} characters`);
                }}
              />
            </Field>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <Stat label="characters" value={info.length} />
              <Stat label="code points" value={info.length} tone="accent" />
              <Stat label="UTF-8 bytes" value={totalBytes} tone="green" />
            </div>
            <div className="mt-3 grid gap-2">
              <div className="panel-flat px-3 py-2">
                <div className="eyebrow">UTF-8 length rules</div>
                <ul className="mono mt-1.5 space-y-0.5 text-[0.7rem] text-[var(--text-dim)]">
                  <li>U+0000…007F → 1 byte (0xxxxxxx)</li>
                  <li>U+0080…07FF → 2 bytes (110xxxxx 10xxxxxx)</li>
                  <li>U+0800…FFFF → 3 bytes (1110xxxx 10xxxxxx 10xxxxxx)</li>
                  <li>U+10000…10FFFF → 4 bytes (11110xxx …)</li>
                </ul>
              </div>
              <Banner tone="info">
                A character is what you see, a code point is its Unicode number (U+XXXX), and an encoded byte sequence is how it is stored.
                They are three different things — “é” is 1 character, 1 code point, 2 bytes.
              </Banner>
            </div>
          </Panel>

          <div className="grid content-start gap-4">
            <Panel title="Code point & byte breakdown" description="One row per character with its decimal, binary and UTF-8 representation." flat>
              {info.length === 0 ? (
                <p className="text-[0.76rem] text-[var(--text-faint)]">Nothing to encode — type something on the left.</p>
              ) : (
                <div className="max-h-[360px] overflow-auto">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>char</th>
                        <th>code point</th>
                        <th>dec</th>
                        <th>binary (16-bit)</th>
                        <th>UTF-8 bytes</th>
                        <th>binary</th>
                        <th>len</th>
                        <th>meaning</th>
                      </tr>
                    </thead>
                    <tbody>
                      {info.map((c, i) => (
                        <tr key={i}>
                          <td className="text-base text-[var(--accent)]">{c.char === " " ? "␣" : c.char}</td>
                          <td className="text-[var(--amber)]">{c.notation}</td>
                          <td>{c.codePoint}</td>
                          <td className="text-[0.7rem] text-[var(--text-faint)]">{toBinary(c.codePoint, 16)}</td>
                          <td className="text-[var(--accent-2)]">{c.utf8.map((b) => toHex(b)).join(" ")}</td>
                          <td className="text-[0.68rem] text-[var(--text-dim)]">{c.utf8Binary.join(" ")}</td>
                          <td>{c.bytes}</td>
                          <td className="text-[0.7rem] text-[var(--text-faint)]">{c.name}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>

            <Panel title="Bytes in memory" description={`The string stored at DS:0100h as ${utf8Bytes.length} consecutive bytes (little-endian model of module 05).`} flat>
              <div className="overflow-x-auto">
                <table className="table text-[0.7rem]">
                  <tbody>
                    {grid.map((row, r) => (
                      <tr key={r}>
                        <td className="text-[var(--text-faint)]">{toHex(r * 16, 4)}</td>
                        {row.map((cell, c) => (
                          <td key={c} className="px-1 text-center">
                            <div
                              className="rounded border px-1 py-0.5"
                              style={{
                                borderColor: c < utf8Bytes.length ? "var(--line-strong)" : "var(--line)",
                                background: c < utf8Bytes.length ? "color-mix(in srgb, var(--accent) 8%, transparent)" : "transparent",
                                color: c < utf8Bytes.length ? "var(--accent)" : "var(--text-faint)",
                              }}
                              title={`${cell.bits} · U+${toHex(cell.byte, 4)}`}
                            >
                              {toHex(cell.byte)}
                            </div>
                            <div className="mt-0.5 text-[0.62rem] text-[var(--text-faint)]">{cell.ascii}</div>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>
        </div>
      )}

      {tab === "bytes" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Numeric value → bytes" description="Enter a value in hex, decimal or binary; the byte order in memory is shown for both conventions.">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Value" htmlFor="val">
                <input id="val" className="input mono" value={value} onChange={(e) => setValue(e.target.value)} />
              </Field>
              <Field label="Width">
                <Seg ariaLabel="Width" value={String(width)} onChange={(v) => setWidth(Number(v) as 8 | 16 | 32)} options={[8, 16, 32].map((w) => ({ value: String(w), label: `${w}-bit` }))} />
              </Field>
            </div>
            {!Number.isFinite(numeric) ? (
              <div className="mt-3">
                <Banner tone="error">Could not parse “{value}”. Use 0x1F4, 500, 11110100b or 1F4h.</Banner>
              </div>
            ) : (
              endian && (
                <div className="mt-4 grid gap-3">
                  <div className="flex flex-wrap gap-1">
                    {endian.little.map((b, i) => (
                      <span key={i} className="bit on" title={`byte ${i}`}>
                        {toHex(b)}
                      </span>
                    ))}
                    <span className="mono self-center text-xs text-[var(--text-faint)]">
                      = {numeric} · {toBinary(numeric, width)}
                    </span>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="panel-flat px-3 py-2.5">
                      <div className="eyebrow">little-endian (8086 / x86)</div>
                      <div className="mono mt-1 text-sm text-[var(--accent)]">{endian.littleHex}</div>
                      <div className="mono mt-1 text-[0.68rem] text-[var(--text-faint)]">lowest address holds the least significant byte</div>
                      <div className="mono mt-2 flex gap-1">
                        {endian.little.map((b, i) => (
                          <span key={i} className="rounded border border-[var(--line-strong)] px-1.5 py-0.5 text-[0.68rem]">
                            {toHex(0x100 + i, 4)} → {toHex(b)}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="panel-flat px-3 py-2.5">
                      <div className="eyebrow">big-endian (network order)</div>
                      <div className="mono mt-1 text-sm text-[var(--amber)]">{endian.bigHex}</div>
                      <div className="mono mt-1 text-[0.68rem] text-[var(--text-faint)]">lowest address holds the most significant byte</div>
                      <div className="mono mt-2 flex gap-1">
                        {endian.big.map((b, i) => (
                          <span key={i} className="rounded border border-[var(--line-strong)] px-1.5 py-0.5 text-[0.68rem]">
                            {toHex(0x100 + i, 4)} → {toHex(b)}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <Banner tone="info">
                    In the 8086 a word such as 1234h is stored as <span className="mono">34 12</span>. Reading it back with a 16-bit access
                    reassembles the original value — that is why <span className="mono">MOV WORD PTR [100h], 1234h</span> writes 34h first.
                  </Banner>
                </div>
              )
            )}
          </Panel>

          <Panel title="Bytes → text (UTF-8 decoder)" description="Paste hex byte pairs to decode them exactly as Unicode specifies, with precise errors for malformed input.">
            <Field label="Bytes (hex pairs)" htmlFor="bytes">
              <input id="bytes" className="input mono" value={byteText} onChange={(e) => setByteText(e.target.value)} placeholder="42 79 74 65" />
            </Field>
            <div className="mt-3 grid gap-2">
              <div className="panel-flat px-3 py-2.5">
                <div className="eyebrow">decoded text</div>
                <div className="mt-1 break-all text-lg text-[var(--accent-2)]">{decode.text || "—"}</div>
              </div>
              {decode.errors.length > 0 && <Banner tone="error">{decode.errors.join(" ")}</Banner>}
              {decode.ok && decode.errors.length === 0 && <Banner tone="ok">Valid UTF-8 — {decode.codePoints.length} code point(s).</Banner>}
              <div className="max-h-56 overflow-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>byte</th>
                      <th>binary</th>
                      <th>role</th>
                      <th>explanation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {decode.sequence.map((s, i) => (
                      <tr key={i}>
                        <td>{i}</td>
                        <td className="text-[var(--accent)]">{toHex(s.byte)}</td>
                        <td className="text-[0.7rem] text-[var(--text-dim)]">{s.bits}</td>
                        <td className="text-[var(--amber)]">{s.role}</td>
                        <td className="text-[0.7rem] text-[var(--text-faint)]">{s.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </Panel>
        </div>
      )}

      {tab === "ascii" && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Panel title="Printable ASCII (32–126)" description="Click a cell to inspect it. ASCII is a 7-bit subset of Unicode: identical code points, identical single-byte UTF-8.">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-1.5">
              {asciiRows.map((row) => (
                <button
                  key={row.code}
                  type="button"
                  onClick={() => setAsciiSel(row.code)}
                  aria-label={`ASCII ${row.code} ${row.name}`}
                  className="rounded-md border px-1.5 py-2 text-center transition"
                  style={{
                    borderColor: asciiSel === row.code ? "var(--accent)" : "var(--line)",
                    background: asciiSel === row.code ? "var(--accent-soft)" : "var(--panel-2)",
                  }}
                >
                  <div className="text-base font-bold" style={{ color: asciiSel === row.code ? "var(--accent)" : "var(--text)" }}>
                    {row.char}
                  </div>
                  <div className="mono text-[0.6rem] text-[var(--text-faint)]">{row.hex}</div>
                </button>
              ))}
            </div>
          </Panel>

          <Panel title="Selected character" flat>
            {(() => {
              const row = asciiRows.find((r) => r.code === asciiSel)!;
              const cp = inspectText(String.fromCharCode(row.code))[0];
              return (
                <div className="grid gap-3">
                  <div className="grid place-items-center rounded-lg border border-[var(--line-strong)] py-6">
                    <span className="text-5xl font-bold text-[var(--accent)]">{row.char}</span>
                    <span className="mono mt-2 text-xs text-[var(--text-faint)]">{row.code} / {row.hex}h</span>
                  </div>
                  <dl className="grid gap-0">
                    <div className="kv">
                      <dt>decimal</dt>
                      <dd>{row.code}</dd>
                    </div>
                    <div className="kv">
                      <dt>binary (7-bit)</dt>
                      <dd>{toBinary(row.code, 7)}</dd>
                    </div>
                    <div className="kv">
                      <dt>binary (8-bit)</dt>
                      <dd>{row.binary}</dd>
                    </div>
                    <div className="kv">
                      <dt>octal</dt>
                      <dd>{row.code.toString(8)}</dd>
                    </div>
                    <div className="kv">
                      <dt>code point</dt>
                      <dd>{cp.notation}</dd>
                    </div>
                    <div className="kv">
                      <dt>UTF-8 byte</dt>
                      <dd>{cp.utf8.map((b) => toHex(b)).join(" ")}</dd>
                    </div>
                    <div className="kv">
                      <dt>name</dt>
                      <dd className="text-[0.72rem]">{row.name}</dd>
                    </div>
                  </dl>
                </div>
              );
            })()}
          </Panel>
        </div>
      )}
    </div>
  );
}
