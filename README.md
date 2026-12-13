# BYTEFORGE STUDIO

**Interactive Computer Organization & 8086 Assembly Language Laboratory**
*Understand the Digital World. One Bit at a Time.*

A university final-year project: six working laboratory modules that show **how** a
result is produced — bit-by-bit arithmetic with carry propagation, gate-level circuits
with automatic truth tables, ALU flags derived from real logic, a fetch–decode–execute
datapath, a genuine 8086 assembler + execution engine, and byte-accurate data
representation.

---

## 1. Key rules of this build

| Rule | Implementation |
| --- | --- |
| **No login / registration / accounts** | There is no auth code, no auth routes, no user tables. The app opens directly on the dashboard. |
| **Direct dashboard access** | `GET /` renders the dashboard with the six module cards. |
| **Local persistence only** | `localStorage` namespace `byteforge:*` stores programs, circuits, activity and preferences, with JSON export/import. |
| **Exactly six modules** | 01 Number Systems · 02 Digital Logic · 03 ALU · 04 CPU Datapath · 05 8086 Assembly · 06 Memory & Data. |
| **No fake functionality** | Every control drives a real engine; unsupported syntax raises an error with a line number. |
| **Deterministic engines** | All computation lives in `src/lib/**` as pure functions, covered by Vitest. No AI-generated answers. |

---

## 2. Technology

* **Next.js 16 (App Router) + React 19 + TypeScript** — the spec asked for React + Vite;
  this workspace is a Next.js App Router project, so the React/TypeScript/Tailwind stack
  is kept and routed with the App Router instead of Vite. All engines are plain TS and
  framework-agnostic (they would port to a Vite SPA unchanged).
* **Tailwind CSS v4** with a custom design-token layer (`src/app/globals.css`) and three
  shipped themes: *Cyberpunk Neon* (default), *Vintage CRT*, *Glassmorphism*.
* **Framer Motion / Lucide React** available; motion respects `prefers-reduced-motion`
  and the in-app reduced-motion switch.
* **Vitest + Testing Library** for the engine and component test suites.
* No backend is required: there is no user data on a server. `src/db` and
  `/api/health` remain from the template and are unused by the application logic.

---

## 3. Getting started

```bash
npm install
npm run dev          # http://localhost:3000
```

Production:

```bash
npm run build
npm run start
```

Environment: no secrets are required for the application itself. `.env` may define
`DATABASE_URL` for the template health check; never commit secrets.

---

## 4. Tests

```bash
npx vitest run                 # full suite
npx vitest run src/tests/assembly.test.ts
```

| Suite | Covers |
| --- | --- |
| `src/tests/number.test.ts` | base conversion (both directions, fractions, negatives, invalid digits), place values, ripple-carry addition with carries, borrow chains, signed overflow vs carry-out, multiplication partial products, restoring division, sign-magnitude / ones' / twos' complement, bitwise logic, logical & arithmetic shifts. |
| `src/tests/logic.test.ts` | every truth-table row of all seven gates, circuit evaluation for all 8 combinations of `(A AND B) OR C`, automatic truth-table generation, unconnected pins, illegal wiring, same-pin conflicts, combinational loop detection, serialisation round-trip. |
| `src/tests/alu.test.ts` | half/full adder and half/full subtractor tables, 8 full-adder rows, 4-bit ALU flags (C/Z/S/V) including carry-without-overflow and overflow-without-carry, logic ops, shifts, opcodes. |
| `src/tests/assembly.test.ts` | lexing, literals, register parent/child relationships, MOV/XCHG/LEA, ADD/SUB/ADC, MUL/IMUL/DIV with overflow, NEG/CMP, AND/OR/XOR/NOT/TEST, SHL/SHR/SAR/ROL/RCR with CL, conditional jumps, LOOP, CALL/RET (and unbalanced RET), PUSH/POP and little-endian stack, indexed memory, DB/DW data, label resolution, INT 21h services, assembler diagnostics (unknown mnemonic, size mismatch, undefined symbol, duplicate label, bad immediate, bad shift count, two base registers), stepping/history, infinite-loop protection, and every shipped example. |
| `src/tests/memory.test.ts` | UTF-8 encoding for 1/2/3/4-byte sequences, per-code-point inspection, decode round-trips, malformed UTF-8 (stray continuation, truncation, bad continuation, overlong), ASCII table, little/big-endian views, memory grid layout. |

---

## 5. Project structure

```
src/
  app/
    page.tsx                 # dashboard (entry point, no auth)
    settings/page.tsx        # preferences, data export/import, engine documentation
    lab/number|logic|alu|cpu|assembly|memory/page.tsx
  components/                # AppShell, Providers, ui primitives
  hooks/useStepPlayer.ts     # play / pause / step / reset controller
  lib/                       # ← pure engines (no React)
    number/convert.ts        # radix parsing, conversion, step-by-step traces
    number/arithmetic.ts     # carries, borrows, products, division, signed encodings
    logic/gates.ts           # gate evaluation + truth tables
    logic/circuit.ts         # netlist validation, evaluation, truth-table generation
    alu/circuits.ts          # half/full adder, subtractors, N-bit ALU + flags
    asm/parse.ts             # lexing, operands, literals, expressions
    asm/assembler.ts         # two-pass assembler with line-numbered diagnostics
    asm/cpu.ts               # registers, 1 MiB memory, stack, flags
    asm/exec.ts              # instruction execution + interrupt services
    asm/examples.ts          # 11 example programs
    memory/encoding.ts       # ASCII/Unicode/UTF-8, endianness, memory grids
    prefs.ts                 # localStorage, activity log, export/import, sound
  modules/<module>/          # UI for each laboratory module
  tests/                     # Vitest suites
```

---

## 6. 8086 model (documented assumptions)

* **Memory**: 1 MiB, `physical = ((segment << 4) + offset) & 0xFFFFF`.
* **Program model**: single segment (.COM style) — `CS = DS = SS = ES = 1000h`,
  `IP = 0100h`, stack top `SS:FFFEh`, words stored little-endian.
* **Instruction sizes** are an educational approximation of the real encodings; offsets,
  labels and jumps stay internally consistent so assembled programs behave correctly.
* **Bare labels are offsets** (`MOV DX, MSG` loads the address — MASM behaviour);
  use `[MSG]` to read the contents.
* **Flags**: CF, ZF, SF, OF, PF, AF, IF, DF updated per instruction; `INC`/`DEC`
  preserve CF; CF means *carry* for addition and *no borrow* for subtraction (x86 rule).
* **Implemented interrupts**: `INT 20h`, `INT 21h` with `AH = 02h` (print char),
  `AH = 09h` (print `$`-terminated string at DS:DX), `AH = 4Ch` (exit with code).
  Anything else raises a runtime error naming the interrupt.
* **Safety**: `run()` stops at 200 000 instructions with a “possible infinite loop”
  error so a bad program cannot freeze the tab.

### Not implemented (reported, never faked)

Prefixes (`REP`, `LOCK`), string instructions, `INT 21h / AH = 01h` (stdin),
far jumps/calls, segment override beyond `seg:` addressing, FPU, and any
undocumented instruction. Unsupported source produces an assembly **error with a
line number**.

---

## 7. Deployment

* **Vercel**: import the repository, framework preset *Next.js*, build `next build`,
  no environment variables needed.
* **Render / Railway**: build `npm run build`, start `npm run start`, health check
  `/api/health`.
* HTTPS is assumed at the platform edge; all data stays client-side.

---

## 8. Academic deliverables supported by this build

The code base is structured to back the usual FYP documentation: SRS and use-case
material map to the six modules, the ER diagram is intentionally *absent* (no accounts —
data is local), the class/architecture diagrams map to `src/lib` (engines) vs
`src/modules` (views), and the test plan maps directly to `src/tests/*` with the
reference cases listed above. Any claimed learning improvement requires a pre-test /
post-test study that has **not** been run — none is claimed here.
