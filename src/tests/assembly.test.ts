import { describe, expect, it } from "vitest";
import { assemble } from "@/lib/asm/assembler";
import { createCpu, getReg, loadUnit, physical, read8, setReg, write16 } from "@/lib/asm/cpu";
import { run, step } from "@/lib/asm/exec";
import { parseNumber, parseOperand, splitLine, splitOperands, stripComment } from "@/lib/asm/parse";
import { EXAMPLES } from "@/lib/asm/examples";

function exec(source: string, maxSteps = 5000) {
  const unit = assemble(source);
  expect(unit.errors, "assembly errors").toEqual([]);
  const cpu = createCpu();
  loadUnit(cpu, unit);
  const result = run(cpu, unit, maxSteps);
  return { cpu, unit, result };
}

describe("line lexing and literals", () => {
  it("strips comments outside quotes", () => {
    expect(stripComment("MOV AX, 5 ; add")).toBe("MOV AX, 5 ");
    expect(stripComment("DB ';' , 5 ; comment")).toBe("DB ';' , 5 ");
  });

  it("splits labels, mnemonics and operands", () => {
    expect(splitLine("START: MOV AX, 5")).toEqual({ label: "START", mnemonic: "mov", rest: "AX, 5" });
    expect(splitLine("  HLT ; done")).toEqual({ label: null, mnemonic: "hlt", rest: "" });
    expect(splitLine("VALS DW 1,2")).toMatchObject({ label: "VALS", mnemonic: "dw" });
  });

  it("splits operands respecting brackets and quotes", () => {
    expect(splitOperands("AX, [BX+SI+4]")).toEqual(["AX", "[BX+SI+4]"]);
    expect(splitOperands("'a,b', CX")).toEqual(["'a,b'", "CX"]);
  });

  it("parses numeric literals in every accepted notation", () => {
    expect(parseNumber("10")).toBe(10);
    expect(parseNumber("-10")).toBe(-10);
    expect(parseNumber("0x1F")).toBe(31);
    expect(parseNumber("1Fh")).toBe(31);
    expect(parseNumber("1010b")).toBe(10);
    expect(parseNumber("0b1010")).toBe(10);
    expect(parseNumber("17o")).toBe(15);
    expect(parseNumber("'A'")).toBe(65);
    expect(parseNumber("LABEL")).toBeNull();
  });

  it("classifies operands", () => {
    expect(parseOperand("AX")).toMatchObject({ ok: true, operand: { type: "reg", name: "AX", size: 2 } });
    expect(parseOperand("al")).toMatchObject({ ok: true, operand: { type: "reg", name: "AL", size: 1 } });
    expect(parseOperand("5")).toMatchObject({ ok: true, operand: { type: "imm" } });
    expect(parseOperand("[BX+SI+2]")).toMatchObject({ ok: true, operand: { type: "mem", base: "BX", index: "SI" } });
    expect(parseOperand("MSG")).toMatchObject({ ok: true, operand: { type: "imm", label: "MSG" } });
    expect(parseOperand("es:[BP-4]")).toMatchObject({ ok: true, operand: { type: "mem", seg: "ES", base: "BP" } });
    expect(parseOperand("[AX]").ok).toBe(false);
  });
});

describe("register relationships", () => {
  it("8-bit registers are views over their 16-bit parent", () => {
    const cpu = createCpu();
    setReg(cpu, "AX", 0x1234);
    expect(getReg(cpu, "AH")).toBe(0x12);
    expect(getReg(cpu, "AL")).toBe(0x34);
    setReg(cpu, "AL", 0xff);
    expect(getReg(cpu, "AX")).toBe(0x12ff);
    setReg(cpu, "AH", 0x00);
    expect(getReg(cpu, "AX")).toBe(0x00ff);
    setReg(cpu, "BX", 0xabcd);
    expect(getReg(cpu, "AX")).toBe(0x00ff); // untouched
  });

  it("segment registers and IP are addressable", () => {
    const cpu = createCpu();
    setReg(cpu, "DS", 0x2000);
    expect(getReg(cpu, "DS")).toBe(0x2000);
    expect(physical(0x1000, 0x0100)).toBe(0x10100);
  });
});

describe("MOV and memory", () => {
  it("executes the reference program MOV/ADD/HLT", () => {
    const { cpu, result } = exec(`MOV AX, 5
MOV BX, 3
ADD AX, BX
HLT`);
    expect(result.status).toBe("halt");
    expect(getReg(cpu, "AX")).toBe(8);
    expect(getReg(cpu, "BX")).toBe(3);
    expect(cpu.steps).toBe(3); // HLT is not counted as an executed step
  });

  it("stores words little-endian", () => {
    const { cpu } = exec(`MOV WORD PTR [100h], 1234h
HLT`);
    expect(read8(cpu, physical(cpu.regs.DS, 0x100))).toBe(0x34);
    expect(read8(cpu, physical(cpu.regs.DS, 0x101))).toBe(0x12);
  });

  it("supports XCHG and LEA", () => {
    const { cpu } = exec(`MOV AX, 1111h
MOV BX, 2222h
XCHG AX, BX
LEA SI, [BX+4]
HLT`);
    expect(getReg(cpu, "AX")).toBe(0x2222);
    expect(getReg(cpu, "BX")).toBe(0x1111);
    expect(getReg(cpu, "SI")).toBe(0x1115); // LEA of [BX+4] with BX = 1111h
  });
});

describe("arithmetic and flags", () => {
  it("sets CF on unsigned carry and OF on signed overflow", () => {
    const { cpu } = exec(`MOV AX, 0FFFFh
ADD AX, 1
HLT`);
    expect(getReg(cpu, "AX")).toBe(0);
    expect(cpu.flags.CF).toBe(1);
    expect(cpu.flags.ZF).toBe(1);

    const ovf = exec(`MOV AL, 7Fh
ADD AL, 1
HLT`);
    expect(getReg(ovf.cpu, "AL")).toBe(0x80);
    expect(ovf.cpu.flags.OF).toBe(1);
    expect(ovf.cpu.flags.SF).toBe(1);
  });

  it("SUB produces borrow in CF", () => {
    const { cpu } = exec(`MOV AX, 4
SUB AX, 9
HLT`);
    expect(getReg(cpu, "AX")).toBe(0xfffb); // −5
    expect(cpu.flags.CF).toBe(1);
    expect(cpu.flags.SF).toBe(1);
  });

  it("INC and DEC preserve CF", () => {
    const { cpu } = exec(`MOV AX, 0FFFFh
ADD AX, 1
DEC CX
HLT`);
    expect(cpu.flags.CF).toBe(1);
    expect(getReg(cpu, "CX")).toBe(0xffff);
  });

  it("multiplies 8-bit into AX", () => {
    const { cpu } = exec(`MOV AL, 12
MOV BL, 5
MUL BL
HLT`);
    expect(getReg(cpu, "AX")).toBe(60);
    expect(cpu.flags.CF).toBe(0);
  });

  it("16-bit MUL uses DX:AX", () => {
    const { cpu } = exec(`MOV AX, 1000
MOV BX, 1000
MUL BX
HLT`);
    // 1000 × 1000 = 1 000 000 = 000F_4240h → DX = 000Fh, AX = 4240h
    expect(getReg(cpu, "DX")).toBe(0x000f);
    expect(getReg(cpu, "AX")).toBe(0x4240);
    expect(cpu.flags.CF).toBe(1); // high half is non-zero
  });

  it("divides with quotient and remainder", () => {
    const { cpu } = exec(`MOV AX, 100
MOV BL, 7
DIV BL
HLT`);
    expect(getReg(cpu, "AL")).toBe(14);
    expect(getReg(cpu, "AH")).toBe(2);
  });

  it("reports divide by zero as a runtime error", () => {
    const { result, cpu } = exec(`MOV AX, 10
MOV BL, 0
DIV BL
HLT`);
    expect(result.status).toBe("error");
    expect(cpu.error).toMatch(/zero/i);
  });

  it("NEG and CMP behave like subtraction", () => {
    const { cpu } = exec(`MOV AL, 5
NEG AL
HLT`);
    expect(getReg(cpu, "AL")).toBe(0xfb);

    const cmp = exec(`MOV AX, 5
CMP AX, 9
HLT`);
    expect(getReg(cmp.cpu, "AX")).toBe(5); // CMP does not write back
    expect(cmp.cpu.flags.CF).toBe(1);
  });
});

describe("logical instructions", () => {
  it("computes AND / OR / XOR / NOT / TEST", () => {
    const { cpu } = exec(`MOV AX, 0F0F0h
AND AX, 0FF0Fh
HLT`);
    expect(getReg(cpu, "AX")).toBe(0xf000);

    const or = exec(`MOV AL, 0C0h
OR  AL, 03h
HLT`);
    expect(getReg(or.cpu, "AL")).toBe(0xc3);

    const xor = exec(`MOV AL, 0FFh
XOR AL, 0FFh
HLT`);
    expect(getReg(xor.cpu, "AL")).toBe(0);
    expect(xor.cpu.flags.ZF).toBe(1);

    const not = exec(`MOV AL, 0F0h
NOT AL
HLT`);
    expect(getReg(not.cpu, "AL")).toBe(0x0f);

    const test = exec(`MOV AX, 00FFh
TEST AX, 0F000h
HLT`);
    expect(getReg(test.cpu, "AX")).toBe(0x00ff);
    expect(test.cpu.flags.ZF).toBe(1);
    expect(test.cpu.flags.CF).toBe(0);
  });
});

describe("shifts and rotates", () => {
  it("SHL / SHR / SAR with immediate counts", () => {
    const shl = exec(`MOV AL, 81h
SHL AL, 1
HLT`);
    expect(getReg(shl.cpu, "AL")).toBe(0x02);
    expect(shl.cpu.flags.CF).toBe(1);

    const shr = exec(`MOV AL, 81h
SHR AL, 1
HLT`);
    expect(getReg(shr.cpu, "AL")).toBe(0x40);
    expect(shr.cpu.flags.CF).toBe(1);

    const sar = exec(`MOV AL, 81h
SAR AL, 1
HLT`);
    expect(getReg(sar.cpu, "AL")).toBe(0xc0);
    expect(sar.cpu.flags.CF).toBe(1);
  });

  it("shift count may come from CL", () => {
    const { cpu } = exec(`MOV AX, 0001h
MOV CL, 4
SHL AX, CL
HLT`);
    expect(getReg(cpu, "AX")).toBe(0x0010);
  });

  it("ROL and RCR rotate through carry", () => {
    const rol = exec(`MOV AL, 81h
ROL AL, 1
HLT`);
    expect(getReg(rol.cpu, "AL")).toBe(0x03);
    expect(rol.cpu.flags.CF).toBe(1);

    const rcr = exec(`MOV AL, 01h
STC
RCR AL, 1
HLT`);
    expect(getReg(rcr.cpu, "AL")).toBe(0x80);
    expect(rcr.cpu.flags.CF).toBe(1);
  });
});

describe("control flow", () => {
  it("takes and skips conditional jumps", () => {
    const taken = exec(`MOV AX, 7
CMP AX, 10
JB  SMALL
MOV BX, 1
JMP DONE
SMALL: MOV BX, 2
DONE:  HLT`);
    expect(getReg(taken.cpu, "BX")).toBe(2);

    const skipped = exec(`MOV AX, 70
CMP AX, 10
JB  SMALL
MOV BX, 1
JMP DONE
SMALL: MOV BX, 2
DONE:  HLT`);
    expect(getReg(skipped.cpu, "BX")).toBe(1);
  });

  it("runs a LOOP until CX reaches zero", () => {
    const { cpu } = exec(`MOV AX, 0
MOV CX, 10
NEXT: ADD AX, CX
LOOP NEXT
HLT`);
    expect(getReg(cpu, "AX")).toBe(55);
    expect(getReg(cpu, "CX")).toBe(0);
  });

  it("CALL pushes the return address and RET pops it", () => {
    const { cpu } = exec(`MOV AX, 5
CALL DOUBLE
HLT
DOUBLE: SHL AX, 1
RET`);
    expect(getReg(cpu, "AX")).toBe(10);
    expect(getReg(cpu, "SP")).toBe(0xfffe);
  });

  it("detects an unbalanced RET", () => {
    const { result } = exec(`RET`);
    expect(result.status).toBe("error");
    expect(result.message).toMatch(/stack/i);
  });

  it("stops an infinite loop at the step limit", () => {
    const unit = assemble(`HERE: JMP HERE
HLT`);
    expect(unit.errors).toEqual([]);
    const cpu = createCpu();
    loadUnit(cpu, unit);
    const res = run(cpu, unit, 500);
    expect(res.status).toBe("error");
    expect(cpu.error).toMatch(/step limit/i);
  });
});

describe("stack operations", () => {
  it("PUSH decrements SP by 2 and POP restores the value", () => {
    const { cpu } = exec(`MOV AX, 1234h
PUSH AX
MOV AX, 0
POP BX
HLT`);
    expect(getReg(cpu, "BX")).toBe(0x1234);
    expect(getReg(cpu, "SP")).toBe(0xfffe);
    expect(getReg(cpu, "AX")).toBe(0);
  });

  it("data pushed is stored little-endian at SS:SP", () => {
    const { cpu } = exec(`MOV AX, 0ABCDh
PUSH AX
HLT`);
    const sp = getReg(cpu, "SP");
    expect(read8(cpu, physical(cpu.regs.SS, sp))).toBe(0xcd);
    expect(read8(cpu, physical(cpu.regs.SS, sp + 1))).toBe(0xab);
  });
});

describe("indexed memory and data directives", () => {
  it("sums a word array through [TABLE+SI]", () => {
    const { cpu } = exec(`MOV CX, 3
MOV SI, 0
XOR AX, AX
SUM: ADD AX, [TABLE+SI]
ADD SI, 2
LOOP SUM
HLT
TABLE DW 10, 20, 30`);
    expect(getReg(cpu, "AX")).toBe(60);
  });

  it("stores DB strings and reads bytes", () => {
    const { cpu } = exec(`MOV AL, [MSG]
HLT
MSG DB 'A', 'B', 'C'`);
    expect(getReg(cpu, "AL")).toBe("A".charCodeAt(0));
  });

  it("resolves a label used as an immediate offset", () => {
    const { cpu } = exec(`MOV AX, TARGET
HLT
TARGET: MOV BX, 1`);
    // 0100h + MOV AX,imm16 (4 bytes) + HLT (1 byte) = 0105h
    expect(getReg(cpu, "AX")).toBe(0x0105);
  });
});

describe("interrupts", () => {
  it("prints a string with INT 21h / AH=09h and exits with 4Ch", () => {
    const { cpu, result } = exec(`MOV DX, MSG
MOV AH, 09h
INT 21h
MOV AX, 4C00h
INT 21h
MSG DB 'HELLO', '$'`);
    expect(result.status).toBe("halt");
    expect(cpu.output).toBe("HELLO");
    expect(cpu.exitCode).toBe(0);
  });

  it("rejects undocumented interrupt services", () => {
    const { result } = exec(`MOV AH, 01h
INT 21h
HLT`);
    expect(result.status).toBe("error");
    expect(result.message).toMatch(/not implemented|not a documented/i);
  });
});

describe("assembler diagnostics", () => {
  it("reports unknown instructions with a line number", () => {
    const unit = assemble(`MOV AX, 1
FOO AX, 2
HLT`);
    expect(unit.errors).toHaveLength(1);
    expect(unit.errors[0]).toMatchObject({ line: 2 });
    expect(unit.errors[0].message).toMatch(/unknown/i);
  });

  it("reports register size mismatch", () => {
    const unit = assemble(`MOV AL, BX
HLT`);
    expect(unit.errors[0].message).toMatch(/size mismatch/i);
  });

  it("reports undefined labels", () => {
    const unit = assemble(`JMP NOWHERE
HLT`);
    expect(unit.errors[0].message).toMatch(/undefined symbol/i);
  });

  it("reports duplicate labels", () => {
    const unit = assemble(`L: NOP
L: NOP
HLT`);
    expect(unit.errors.some((e) => /duplicate/i.test(e.message))).toBe(true);
  });

  it("reports illegal immediates and bad shift counts", () => {
    expect(assemble(`MOV AL, 300
HLT`).errors[0].message).toMatch(/does not fit/i);
    expect(assemble(`SHL AX, BX
HLT`).errors[0].message).toMatch(/CL/i);
    expect(assemble(`MOV AX, BX, CX
HLT`).errors[0].message).toMatch(/operand/i);
    expect(assemble(`MUL 5
HLT`).errors[0].message).toMatch(/immediate/i);
  });

  it("rejects two base registers in one memory operand", () => {
    const unit = assemble(`MOV AX, [BX+BP]
HLT`);
    expect(unit.errors[0].message).toMatch(/base register/i);
  });
});

describe("stepping", () => {
  it("advances IP and highlights one source line per step", () => {
    const unit = assemble(`MOV AX, 1
MOV BX, 2
HLT`);
    const cpu = createCpu();
    loadUnit(cpu, unit);
    expect(step(cpu, unit).status).toBe("ok");
    expect(cpu.currentLine).toBe(1);
    expect(cpu.ip).toBeGreaterThan(0x100);
    step(cpu, unit);
    expect(cpu.currentLine).toBe(2);
    expect(cpu.history).toHaveLength(2);
    expect(step(cpu, unit).status).toBe("halt");
  });
});

describe("shipped examples", () => {
  it("every example assembles cleanly", () => {
    for (const ex of EXAMPLES) {
      const unit = assemble(ex.source);
      expect(unit.errors, `${ex.id} assembly errors`).toEqual([]);
      expect(unit.instructions.length, `${ex.id} instructions`).toBeGreaterThan(0);
    }
  });

  it("every example runs to HLT without runtime errors", () => {
    for (const ex of EXAMPLES) {
      const unit = assemble(ex.source);
      const cpu = createCpu();
      loadUnit(cpu, unit);
      const res = run(cpu, unit, 20000);
      expect(res.status, `${ex.id}: ${res.message ?? ""}`).toBe("halt");
      expect(cpu.error, ex.id).toBeNull();
    }
  });

  it("produces the documented results", () => {
    const runEx = (id: string) => {
      const ex = EXAMPLES.find((e) => e.id === id)!;
      const unit = assemble(ex.source);
      const cpu = createCpu();
      loadUnit(cpu, unit);
      run(cpu, unit, 20000);
      return cpu;
    };
    expect(getReg(runEx("addition"), "AX")).toBe(8);
    expect(getReg(runEx("multiplication"), "AX")).toBe(60);
    expect(getReg(runEx("division"), "AL")).toBe(14);
    expect(getReg(runEx("division"), "AH")).toBe(2);
    expect(getReg(runEx("loop"), "AX")).toBe(55);
    expect(getReg(runEx("array"), "AX")).toBe(150);
    expect(getReg(runEx("stack"), "BX")).toBe(0x1234);
    expect(getReg(runEx("largest"), "AL")).toBe(12);
    expect(getReg(runEx("callret"), "AX")).toBe(10);
    expect(getReg(runEx("bitwise"), "AX")).toBe(0x30);
    expect(runEx("string").output).toBe("HELLO FROM 8086\r\n");
  });
});
