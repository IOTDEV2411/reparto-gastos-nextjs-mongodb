"use client";

import { useActionState, useState } from "react";
import { addMemberAction } from "@/lib/actions/members";
import {
  INITIAL_ACTION_STATE,
  type AddMemberActionState,
} from "@/lib/actions/types";

interface AddMemberFormProps {
  groupSlug: string;
}

const initialMemberState: AddMemberActionState = INITIAL_ACTION_STATE;

export function AddMemberForm({ groupSlug }: AddMemberFormProps) {
  const [name, setName] = useState("");
  const [state, formAction, isPending] = useActionState(
    async (prevState: AddMemberActionState, formData: FormData) => {
      const result = await addMemberAction(prevState, formData);
      if (result.ok) {
        setName("");
      }
      return result;
    },
    initialMemberState,
  );

  const nameError = state.fieldErrors?.name?.[0];

  return (
    <form action={formAction} className="space-y-3" noValidate>
      <input type="hidden" name="groupSlug" value={groupSlug} />

      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="add-member-name" className="sr-only">
          Nombre del miembro
        </label>
        <input
          id="add-member-name"
          name="name"
          type="text"
          required
          maxLength={60}
          autoComplete="off"
          placeholder="Nombre (ej. Ana, Bruno...)"
          value={name}
          onChange={(event) => setName(event.target.value)}
          disabled={isPending}
          aria-invalid={Boolean(nameError)}
          className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 shadow-xs transition placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:bg-slate-100"
        />
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex shrink-0 items-center justify-center rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? "Añadiendo..." : "Añadir miembro"}
        </button>
      </div>

      {nameError && (
        <p role="alert" className="text-xs font-medium text-rose-600">
          {nameError}
        </p>
      )}

      {state.error && !nameError && (
        <p role="alert" className="text-xs font-medium text-rose-600">
          {state.error}
        </p>
      )}

      {state.ok && state.message && (
        <p
          aria-live="polite"
          className="text-xs font-medium text-emerald-700"
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
