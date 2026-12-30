import {
  DomainError,
  type ExpenseDto,
  type GroupSettlementDto,
  type MemberBalanceDto,
  type MemberDto,
  type SettlementTransactionDto,
} from "./types";

export type SettlementMemberInput = Pick<MemberDto, "id" | "name" | "createdAt">;
export type SettlementExpenseInput = Pick<ExpenseDto, "amountCents" | "paidBy">;

interface HeapParty {
  memberId: string;
  name: string;
  createdAt: string;
  remainingCents: number;
}

function normalizeZero(value: number): number {
  return value === 0 ? 0 : value;
}

function compareStringAsc(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function compareMembersDeterministically(
  a: Pick<SettlementMemberInput, "id" | "createdAt">,
  b: Pick<SettlementMemberInput, "id" | "createdAt">,
): number {
  return (
    compareStringAsc(a.createdAt, b.createdAt) ||
    compareStringAsc(a.id, b.id)
  );
}

/**
 * Orden de prioridad para el heap máximo:
 * 1) Mayor importe pendiente (`remainingCents DESC`)
 * 2) Desempate determinista por `createdAt ASC, memberId ASC`.
 */
function hasHigherPriority(a: HeapParty, b: HeapParty): boolean {
  if (a.remainingCents !== b.remainingCents) {
    return a.remainingCents > b.remainingCents;
  }
  const byDate = compareStringAsc(a.createdAt, b.createdAt);
  if (byDate !== 0) {
    return byDate < 0;
  }
  return compareStringAsc(a.memberId, b.memberId) < 0;
}

class DeterministicMaxHeap {
  private readonly items: HeapParty[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: HeapParty): void {
    this.items.push(item);
    this.siftUp(this.items.length - 1);
  }

  pop(): HeapParty | undefined {
    if (this.items.length === 0) {
      return undefined;
    }

    const top = this.items[0];
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      this.siftDown(0);
    }
    return top;
  }

  private siftUp(index: number): void {
    let current = index;
    while (current > 0) {
      const parent = Math.floor((current - 1) / 2);
      if (hasHigherPriority(this.items[current], this.items[parent])) {
        [this.items[current], this.items[parent]] = [
          this.items[parent],
          this.items[current],
        ];
        current = parent;
      } else {
        break;
      }
    }
  }

  private siftDown(index: number): void {
    let current = index;
    const length = this.items.length;

    while (true) {
      const left = 2 * current + 1;
      const right = 2 * current + 2;
      let best = current;

      if (left < length && hasHigherPriority(this.items[left], this.items[best])) {
        best = left;
      }
      if (right < length && hasHigherPriority(this.items[right], this.items[best])) {
        best = right;
      }
      if (best === current) {
        break;
      }

      [this.items[current], this.items[best]] = [
        this.items[best],
        this.items[current],
      ];
      current = best;
    }
  }
}

/**
 * Calcula los balances por miembro y la lista determinista de transferencias
 * para saldar las cuentas del grupo trabajando estrictamente en céntimos enteros.
 *
 * Reglas garantizadas:
 * - Orden determinista de miembros (`createdAt ASC, id ASC`).
 * - Para cada gasto de `amountCents` repartido entre `N` miembros, los primeros
 *   `amountCents % N` miembros reciben `+1` céntimo (`1000 / 3 -> 334, 333, 333`).
 * - Invariante estricto `sum(balances.netCents) === 0`.
 * - Emparejamiento greedy `O(N log N)` con heaps máximos deterministas que
 *   garantiza `transactions.length <= Math.max(0, N - 1)` y salda todos los
 *   balances exactamente a `0`.
 */
export function calculateGroupSettlement(
  members: readonly SettlementMemberInput[],
  expenses: readonly SettlementExpenseInput[],
): GroupSettlementDto {
  const sortedMembers = [...members].sort(compareMembersDeterministically);
  const memberIndexById = new Map<string, number>();

  for (let i = 0; i < sortedMembers.length; i += 1) {
    memberIndexById.set(sortedMembers[i].id, i);
  }

  // Validación defensiva de todos los gastos antes de acumular.
  for (const expense of expenses) {
    if (!Number.isSafeInteger(expense.amountCents) || expense.amountCents <= 0) {
      throw new DomainError(
        "VALIDATION_ERROR",
        "Cada gasto debe tener un importe entero seguro mayor que cero en céntimos.",
      );
    }

    if (!memberIndexById.has(expense.paidBy)) {
      throw new DomainError(
        "MEMBER_NOT_IN_GROUP",
        "Un gasto hace referencia a un pagador que no pertenece al grupo.",
      );
    }
  }

  const memberCount = sortedMembers.length;
  if (memberCount === 0) {
    return {
      totalExpensesCents: 0,
      balances: [],
      transactions: [],
    };
  }

  const paidByIndex = new Array<number>(memberCount).fill(0);
  const shareByIndex = new Array<number>(memberCount).fill(0);
  let totalExpensesCents = 0;

  for (const expense of expenses) {
    const payerIndex = memberIndexById.get(expense.paidBy)!;
    paidByIndex[payerIndex] += expense.amountCents;
    totalExpensesCents += expense.amountCents;

    const baseShare = Math.floor(expense.amountCents / memberCount);
    const remainder = expense.amountCents % memberCount;

    for (let i = 0; i < memberCount; i += 1) {
      shareByIndex[i] += baseShare + (i < remainder ? 1 : 0);
    }
  }

  const balances: MemberBalanceDto[] = [];
  const creditors = new DeterministicMaxHeap();
  const debtors = new DeterministicMaxHeap();
  let balanceSum = 0;

  for (let i = 0; i < memberCount; i += 1) {
    const member = sortedMembers[i];
    const paidCents = normalizeZero(paidByIndex[i]);
    const shareCents = normalizeZero(shareByIndex[i]);
    const netCents = normalizeZero(paidCents - shareCents);

    balanceSum += netCents;
    balances.push({
      memberId: member.id,
      name: member.name,
      paidCents,
      shareCents,
      netCents,
    });

    if (netCents > 0) {
      creditors.push({
        memberId: member.id,
        name: member.name,
        createdAt: member.createdAt,
        remainingCents: netCents,
      });
    } else if (netCents < 0) {
      debtors.push({
        memberId: member.id,
        name: member.name,
        createdAt: member.createdAt,
        remainingCents: -netCents,
      });
    }
  }

  if (balanceSum !== 0) {
    throw new DomainError(
      "DATABASE_ERROR",
      `Invariante de liquidación roto: la suma de balances netos es ${balanceSum} en lugar de 0.`,
    );
  }

  const transactions: SettlementTransactionDto[] = [];

  while (debtors.size > 0 && creditors.size > 0) {
    const debtor = debtors.pop()!;
    const creditor = creditors.pop()!;
    const transferCents = Math.min(debtor.remainingCents, creditor.remainingCents);

    transactions.push({
      fromMemberId: debtor.memberId,
      fromName: debtor.name,
      toMemberId: creditor.memberId,
      toName: creditor.name,
      amountCents: transferCents,
    });

    const debtorRemaining = normalizeZero(debtor.remainingCents - transferCents);
    const creditorRemaining = normalizeZero(
      creditor.remainingCents - transferCents,
    );

    if (debtorRemaining > 0) {
      debtors.push({
        ...debtor,
        remainingCents: debtorRemaining,
      });
    }

    if (creditorRemaining > 0) {
      creditors.push({
        ...creditor,
        remainingCents: creditorRemaining,
      });
    }
  }

  return {
    totalExpensesCents: normalizeZero(totalExpensesCents),
    balances,
    transactions,
  };
}
