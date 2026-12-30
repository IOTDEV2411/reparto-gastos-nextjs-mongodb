import { describe, expect, it } from "vitest";
import {
  calculateGroupSettlement,
  type SettlementExpenseInput,
  type SettlementMemberInput,
} from "@/lib/settlement";
import { DomainError } from "@/lib/types";

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("lib/settlement", () => {
  it("reparte 10 € (1000 céntimos) entre 3 miembros con resto determinista (334, 333, 333)", () => {
    const members: SettlementMemberInput[] = [
      { id: "m3", name: "Clara", createdAt: "2026-01-01T10:02:00.000Z" },
      { id: "m1", name: "Ana", createdAt: "2026-01-01T10:00:00.000Z" },
      { id: "m2", name: "Bruno", createdAt: "2026-01-01T10:01:00.000Z" },
    ];
    const expenses: SettlementExpenseInput[] = [
      { amountCents: 1000, paidBy: "m1" },
    ];

    const result = calculateGroupSettlement(members, expenses);

    expect(result.totalExpensesCents).toBe(1000);
    expect(result.balances).toEqual([
      {
        memberId: "m1",
        name: "Ana",
        paidCents: 1000,
        shareCents: 334,
        netCents: 666,
      },
      {
        memberId: "m2",
        name: "Bruno",
        paidCents: 0,
        shareCents: 333,
        netCents: -333,
      },
      {
        memberId: "m3",
        name: "Clara",
        paidCents: 0,
        shareCents: 333,
        netCents: -333,
      },
    ]);

    const netSum = result.balances.reduce((acc, item) => acc + item.netCents, 0);
    expect(netSum).toBe(0);

    expect(result.transactions).toEqual([
      {
        fromMemberId: "m2",
        fromName: "Bruno",
        toMemberId: "m1",
        toName: "Ana",
        amountCents: 333,
      },
      {
        fromMemberId: "m3",
        fromName: "Clara",
        toMemberId: "m1",
        toName: "Ana",
        amountCents: 333,
      },
    ]);
  });

  it("aplica desempate determinista por id ASC cuando createdAt coincide", () => {
    const sameDate = "2026-01-01T12:00:00.000Z";
    const members: SettlementMemberInput[] = [
      { id: "c-member", name: "Carlos", createdAt: sameDate },
      { id: "a-member", name: "Alba", createdAt: sameDate },
      { id: "b-member", name: "Berta", createdAt: sameDate },
    ];
    const expenses: SettlementExpenseInput[] = [
      { amountCents: 1001, paidBy: "c-member" }, // 334, 334, 333 -> a (+1), b (+1), c (0)
    ];

    const first = calculateGroupSettlement(members, expenses);
    const second = calculateGroupSettlement([...members].reverse(), expenses);

    expect(first).toEqual(second);
    expect(first.balances.map((b) => [b.memberId, b.shareCents])).toEqual([
      ["a-member", 334],
      ["b-member", 334],
      ["c-member", 333],
    ]);
    expect(first.transactions).toEqual([
      {
        fromMemberId: "a-member",
        fromName: "Alba",
        toMemberId: "c-member",
        toName: "Carlos",
        amountCents: 334,
      },
      {
        fromMemberId: "b-member",
        fromName: "Berta",
        toMemberId: "c-member",
        toName: "Carlos",
        amountCents: 334,
      },
    ]);
  });

  it("maneja 0 miembros, 1 miembro, 0 gastos y estado todo saldado sin -0", () => {
    expect(calculateGroupSettlement([], [])).toEqual({
      totalExpensesCents: 0,
      balances: [],
      transactions: [],
    });

    const single = calculateGroupSettlement(
      [{ id: "m1", name: "Ana", createdAt: "2026-01-01T00:00:00.000Z" }],
      [{ amountCents: 2500, paidBy: "m1" }],
    );
    expect(single.totalExpensesCents).toBe(2500);
    expect(single.transactions).toEqual([]);
    expect(Object.is(single.balances[0].netCents, 0)).toBe(true);

    const noExpenses = calculateGroupSettlement(
      [
        { id: "m1", name: "Ana", createdAt: "2026-01-01T00:00:00.000Z" },
        { id: "m2", name: "Luis", createdAt: "2026-01-01T00:01:00.000Z" },
      ],
      [],
    );
    expect(noExpenses.totalExpensesCents).toBe(0);
    expect(noExpenses.transactions).toEqual([]);
    expect(noExpenses.balances.every((b) => Object.is(b.netCents, 0))).toBe(true);

    const allSettled = calculateGroupSettlement(
      [
        { id: "m1", name: "Ana", createdAt: "2026-01-01T00:00:00.000Z" },
        { id: "m2", name: "Luis", createdAt: "2026-01-01T00:01:00.000Z" },
      ],
      [
        { amountCents: 1500, paidBy: "m1" },
        { amountCents: 1500, paidBy: "m2" },
      ],
    );
    expect(allSettled.totalExpensesCents).toBe(3000);
    expect(allSettled.transactions).toEqual([]);
    expect(allSettled.balances.every((b) => Object.is(b.netCents, 0))).toBe(true);
  });

  it("rechaza con DomainError importes inválidos o pagadores ajenos al grupo", () => {
    const members: SettlementMemberInput[] = [
      { id: "m1", name: "Ana", createdAt: "2026-01-01T00:00:00.000Z" },
    ];

    expect(() =>
      calculateGroupSettlement(members, [{ amountCents: 0, paidBy: "m1" }]),
    ).toThrow(DomainError);

    expect(() =>
      calculateGroupSettlement(members, [{ amountCents: -500, paidBy: "m1" }]),
    ).toThrow(DomainError);

    expect(() =>
      calculateGroupSettlement(members, [{ amountCents: 12.5, paidBy: "m1" }]),
    ).toThrow(DomainError);

    expect(() =>
      calculateGroupSettlement(members, [
        { amountCents: Number.MAX_SAFE_INTEGER + 1, paidBy: "m1" },
      ]),
    ).toThrow(DomainError);

    try {
      calculateGroupSettlement(members, [
        { amountCents: 1000, paidBy: "intruso" },
      ]);
      expect.unreachable("Debió lanzar MEMBER_NOT_IN_GROUP");
    } catch (error) {
      expect(error).toBeInstanceOf(DomainError);
      expect((error as DomainError).code).toBe("MEMBER_NOT_IN_GROUP");
    }

    expect(() =>
      calculateGroupSettlement([], [{ amountCents: 500, paidBy: "m1" }]),
    ).toThrow(DomainError);
  });

  it("cumple sum(balances) === 0, liquidación exacta a 0 y tx.length <= N - 1 en 60 escenarios con semilla fija", () => {
    const rand = createSeededRng(202607);

    for (let scenario = 0; scenario < 60; scenario += 1) {
      const memberCount = 2 + Math.floor(rand() * 14); // 2..15 miembros
      const expenseCount = 1 + Math.floor(rand() * 30); // 1..30 gastos

      const members: SettlementMemberInput[] = [];
      for (let m = 0; m < memberCount; m += 1) {
        const minute = String(m % 5).padStart(2, "0"); // fuerza empates de fecha
        members.push({
          id: `member-${String(m).padStart(2, "0")}`,
          name: `Persona ${m}`,
          createdAt: `2026-03-01T10:${minute}:00.000Z`,
        });
      }

      const expenses: SettlementExpenseInput[] = [];
      for (let e = 0; e < expenseCount; e += 1) {
        const payerIndex = Math.floor(rand() * memberCount);
        const amountCents = 1 + Math.floor(rand() * 50_000);
        expenses.push({
          amountCents,
          paidBy: members[payerIndex].id,
        });
      }

      const result = calculateGroupSettlement(members, expenses);
      const reversedResult = calculateGroupSettlement(
        [...members].reverse(),
        [...expenses].reverse(),
      );

      // Determinismo total independiente del orden de entrada.
      expect(result).toEqual(reversedResult);

      // Invariante de conservación de céntimos.
      const netSum = result.balances.reduce((acc, b) => acc + b.netCents, 0);
      const paidSum = result.balances.reduce((acc, b) => acc + b.paidCents, 0);
      const shareSum = result.balances.reduce((acc, b) => acc + b.shareCents, 0);

      expect(netSum).toBe(0);
      expect(paidSum).toBe(result.totalExpensesCents);
      expect(shareSum).toBe(result.totalExpensesCents);

      // Cota superior garantizada por el emparejamiento greedy.
      expect(result.transactions.length).toBeLessThanOrEqual(memberCount - 1);

      // Aplicar las transferencias debe dejar todos los saldos en 0 exacto.
      const remaining = new Map<string, number>();
      for (const balance of result.balances) {
        remaining.set(balance.memberId, balance.netCents);
      }

      for (const tx of result.transactions) {
        expect(Number.isSafeInteger(tx.amountCents)).toBe(true);
        expect(tx.amountCents).toBeGreaterThan(0);
        expect(tx.fromMemberId).not.toBe(tx.toMemberId);

        remaining.set(
          tx.fromMemberId,
          (remaining.get(tx.fromMemberId) ?? 0) + tx.amountCents,
        );
        remaining.set(
          tx.toMemberId,
          (remaining.get(tx.toMemberId) ?? 0) - tx.amountCents,
        );
      }

      for (const value of remaining.values()) {
        expect(value).toBe(0);
      }
    }
  });
});
