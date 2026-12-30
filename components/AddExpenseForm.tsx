"use client";

import { useActionState, useState } from "react";
import { addExpenseAction } from "@/lib/actions/expenses";
import {
  INITIAL_ACTION_STATE,
  type AddExpenseActionState,
} from "@/lib/actions/types";
import type { MemberDto } from "@/lib/types";

interface AddExpenseFormProps {
  groupSlug: string;
  members: MemberDto[];
}

const initialExpenseState: AddExpenseActionState = INITIAL_ACTION_STATE;

export function AddExpenseForm({ groupSlug, members }: AddExpenseFormProps) {
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [paidBy, setPaidBy] = useState(() => members[0]?.id ?? "");

  const [state, formAction, isPending] = useActionState(
    async (prevState: AddExpenseActionState, formData: FormData) => {
      const result = await addExpenseAction(prevState, formData);
      if (result.ok) {
        setDescription("");
        setAmount("");
      }
      return result;
    },
    initialExpenseState,
  );

  const hasMembers = members.length > 0;
  const effectivePaidBy = members.some((member) => member.id === paidBy)
    ? paidBy
    : (members[0]?.id ?? "");
  const descriptionError = state.fieldErrors?.description?.[0];
  const amountError = state.fieldErrors?.amount?.[0];
  const paidByError = state.fieldErrors?.paidBy?.[0];

  if (!hasMembers) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        Añade primero los miembros del grupo para poder registrar gastos y
        calcular el reparto.
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <input type="hidden" name="groupSlug" value={groupSlug} />

      <div>
        <label
          htmlFor="expense-description"
          className="block text-sm font-medium text-slate-700"
        >
          Concepto del gasto
        </label>
        <input
          id="expense-description"
          name="description"
          type="text"
          required
          maxLength={120}
          autoComplete="off"
          placeholder="Ej. Cena italiana, gasolina, entradas..."
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          disabled={isPending}
          aria-invalid={Boolean(descriptionError)}
          className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 shadow-xs transition placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:bg-slate-100"
        />
        {descriptionError && (
          <p role="alert" className="mt-1 text-xs font-medium text-rose-600">
            {descriptionError}
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="expense-amount"
            className="block text-sm font-medium text-slate-700"
          >
            Importe (€)
          </label>
          <input
            id="expense-amount"
            name="amount"
            type="text"
            inputMode="decimal"
            required
            autoComplete="off"
            placeholder="Ej. 24,50"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            disabled={isPending}
            aria-invalid={Boolean(amountError)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 shadow-xs transition placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:bg-slate-100"
          />
          {amountError && (
            <p role="alert" className="mt-1 text-xs font-medium text-rose-600">
              {amountError}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="expense-paid-by"
            className="block text-sm font-medium text-slate-700"
          >
            Pagado por
          </label>
          <select
            id="expense-paid-by"
            name="paidBy"
            required
            value={effectivePaidBy}
            onChange={(event) => setPaidBy(event.target.value)}
            disabled={isPending}
            aria-invalid={Boolean(paidByError)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 shadow-xs transition focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:bg-slate-100"
          >
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>
          {paidByError && (
            <p role="alert" className="mt-1 text-xs font-medium text-rose-600">
              {paidByError}
            </p>
          )}
        </div>
      </div>

      {state.error && !descriptionError && !amountError && !paidByError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700"
        >
          {state.error}
        </div>
      )}

      {state.ok && state.message && (
        <p aria-live="polite" className="text-xs font-medium text-emerald-700">
          {state.message}
        </p>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="inline-flex w-full items-center justify-center rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? "Guardando gasto..." : "Apuntar gasto"}
      </button>
    </form>
  );
}
