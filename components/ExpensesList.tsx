"use client";

import { useActionState, useMemo, useState } from "react";
import { deleteExpenseAction } from "@/lib/actions/expenses";
import {
  INITIAL_ACTION_STATE,
  type DeleteExpenseActionState,
} from "@/lib/actions/types";
import { formatCentsEUR, formatIsoDateES } from "@/lib/format";
import type { ExpenseDto, MemberDto } from "@/lib/types";

interface ExpensesListProps {
  groupSlug: string;
  expenses: ExpenseDto[];
  members: MemberDto[];
}

interface ExpenseRowProps {
  groupSlug: string;
  expense: ExpenseDto;
  payerName: string;
}

const initialDeleteState: DeleteExpenseActionState = INITIAL_ACTION_STATE;

function ExpenseRow({ groupSlug, expense, payerName }: ExpenseRowProps) {
  const [confirming, setConfirming] = useState(false);
  const [state, formAction, isPending] = useActionState(
    deleteExpenseAction,
    initialDeleteState,
  );

  return (
    <li className="rounded-xl border border-slate-200 bg-white px-4 py-3 transition hover:border-slate-300">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900">
            {expense.description}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Pagado por <span className="font-medium text-slate-700">{payerName}</span>{" "}
            · <time dateTime={expense.createdAt}>{formatIsoDateES(expense.createdAt)}</time>
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
          <span className="text-base font-bold tabular-nums text-slate-900">
            {formatCentsEUR(expense.amountCents)}
          </span>

          {!confirming ? (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
            >
              Eliminar
            </button>
          ) : (
            <form action={formAction} className="inline-flex items-center gap-1.5">
              <input type="hidden" name="groupSlug" value={groupSlug} />
              <input type="hidden" name="expenseId" value={expense.id} />
              <span className="text-xs font-medium text-rose-700">
                ¿Eliminar?
              </span>
              <button
                type="submit"
                disabled={isPending}
                className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
              >
                {isPending ? "Eliminando..." : "Confirmar"}
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => setConfirming(false)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
              >
                Cancelar
              </button>
            </form>
          )}
        </div>
      </div>

      {state.error && (
        <p role="alert" className="mt-2 text-xs font-medium text-rose-600">
          {state.error}
        </p>
      )}
    </li>
  );
}

export function ExpensesList({
  groupSlug,
  expenses,
  members,
}: ExpensesListProps) {
  // El Map se construye exclusivamente en el cliente a partir de DTOs planos.
  const memberNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const member of members) {
      map.set(member.id, member.name);
    }
    return map;
  }, [members]);

  if (expenses.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-8 text-center">
        <p className="text-sm font-medium text-slate-700">
          Aún no hay gastos registrados
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Apunta el primer gasto compartido para ver aquí el historial y calcular
          quién debe a quién.
        </p>
      </div>
    );
  }

  return (
    <ul className="space-y-2.5" aria-label="Historial de gastos">
      {expenses.map((expense) => (
        <ExpenseRow
          key={expense.id}
          groupSlug={groupSlug}
          expense={expense}
          payerName={memberNameById.get(expense.paidBy) ?? "Miembro"}
        />
      ))}
    </ul>
  );
}
