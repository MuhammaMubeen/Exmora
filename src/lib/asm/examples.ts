/**
 * BYTEFORGE — example programs for the 8086 simulator.
 * Every example assembles without errors and is executed by the real engine;
 * the expected state documented here is what the tests assert.
 */

export type Example = {
  id: string;
  title: string;
  description: string;
  expected: string;
  source: string;
};

export const EXAMPLES: Example[] = [
  {
    id: "addition",
    title: "Addition of two numbers",
    description: "MOV / ADD then HLT.",
    expected: "AX = 0008h, BX = 0003h",
    source: `; Two numbers are added and the result is left in AX
        MOV AX, 5
        MOV BX, 3
        ADD AX, BX
        HLT`,
  },
  {
    id: "subtraction",
    title: "Subtraction with flags",
    description: "SUB sets CF/ZF/SF; CMP is shown for comparison without writing back.",
    expected: "AX = 0002h after SUB; flags from CMP 5,9 → CF=1",
    source: `        MOV AX, 7
        SUB AX, 5        ; AX = 2
        MOV BX, 5
        CMP BX, 9        ; 5 < 9 → CF = 1, ZF = 0
        HLT`,
  },
  {
    id: "multiplication",
    title: "8-bit multiplication",
    description: "MUL BL stores the 16-bit product in AX.",
    expected: "AX = 003Ch (60)",
    source: `        MOV AL, 12
        MOV BL, 5
        MUL BL           ; AX = AL × BL
        HLT`,
  },
  {
    id: "division",
    title: "Division with remainder",
    description: "DIV BL divides AX by BL: quotient → AL, remainder → AH.",
    expected: "AL = 0Eh (14), AH = 02h (2)",
    source: `        MOV AX, 100
        MOV BL, 7
        DIV BL           ; 100 = 7 × 14 + 2
        HLT`,
  },
  {
    id: "conditional",
    title: "Compare and conditional jump",
    description: "CMP followed by JB / JMP selects one of two branches.",
    expected: "BX = 0002h (the SMALL branch was taken)",
    source: `        MOV AX, 7
        CMP AX, 10
        JB  SMALL        ; unsigned below → taken
        MOV BX, 1
        JMP DONE
SMALL:  MOV BX, 2
DONE:   HLT`,
  },
  {
    id: "loop",
    title: "LOOP — sum 1 to 10",
    description: "CX counts down; LOOP decrements CX and jumps while CX ≠ 0.",
    expected: "AX = 0037h (55), CX = 0000h",
    source: `        MOV AX, 0
        MOV CX, 10
NEXT:   ADD AX, CX
        LOOP NEXT
        HLT`,
  },
  {
    id: "array",
    title: "Array sum with indexed addressing",
    description: "Word array summed through [VALS+SI] with a 2-byte stride.",
    expected: "AX = 0096h (150)",
    source: `        MOV CX, 5
        MOV SI, 0
        XOR AX, AX
SUM:    ADD AX, [VALS+SI]
        ADD SI, 2
        LOOP SUM
        HLT
VALS    DW 10, 20, 30, 40, 50`,
  },
  {
    id: "stack",
    title: "PUSH and POP",
    description: "The stack grows down from offset FFEh within SS.",
    expected: "BX = 1234h, SP decreased by 4 over the two pushes",
    source: `        MOV AX, 1234h
        PUSH AX
        MOV AX, 0
        POP BX           ; BX = 1234h
        HLT`,
  },
  {
    id: "largest",
    title: "Largest value in a byte array",
    description: "Scans five bytes keeping the maximum in AL.",
    expected: "AL = 0Ch (12)",
    source: `        MOV CX, 4
        MOV SI, 1
        MOV AL, [ARRAY]  ; first element
NEXT:   MOV AH, [ARRAY+SI]
        CMP AL, AH
        JAE SKIP
        MOV AL, AH
SKIP:   INC SI
        LOOP NEXT
        HLT
ARRAY   DB 3, 9, 4, 12, 7`,
  },
  {
    id: "callret",
    title: "CALL / RET subroutine",
    description: "The return address is pushed, then popped by RET.",
    expected: "AX = 000Ah (10) after returning from DOUBLE",
    source: `        MOV AX, 5
        CALL DOUBLE
        HLT
DOUBLE: SHL AX, 1       ; AX × 2
        RET`,
  },
  {
    id: "string",
    title: "String output with INT 21h",
    description: "AH=09h prints the '$'-terminated string at DS:DX, AH=4Ch exits.",
    expected: "output = 'HELLO FROM 8086\\r\\n', exit code 0",
    source: `        MOV DX, MSG
        MOV AH, 09h
        INT 21h
        MOV AX, 4C00h
        INT 21h
MSG     DB 'HELLO FROM 8086', 0Dh, 0Ah, '$'`,
  },
  {
    id: "bitwise",
    title: "Bitwise logic and shifts",
    description: "AND / OR / XOR / NOT with SHL and SHR on the result.",
    expected: "AX = 0030h after the shifts",
    source: `        MOV AX, 0F0Fh
        AND AX, 0FF00h   ; AX = 0F00h
        OR  AX, 0030h    ; AX = 0F30h
        SHR AX, 4        ; AX = 00F3h
        AND AX, 00FFh    ; AX = 00F3h ... then mask high nibble
        AND AX, 00F0h    ; AX = 00F0h
        SHR AX, 4        ; AX = 000Fh
        ADD AX, 0021h    ; AX = 0030h
        HLT`,
  },
];

export function exampleById(id: string): Example | undefined {
  return EXAMPLES.find((e) => e.id === id);
}
