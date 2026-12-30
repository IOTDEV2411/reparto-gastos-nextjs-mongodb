"use client";

import { useActionState, useState } from "react";
import { findGroupAction } from "@/lib/actions/groups";
import { INITIAL_ACTION_STATE } from "@/lib/actions/types";

export function FindGroupForm() {
  const [groupName, setGroupName] = useState("");
  const [state, formAction, isPending] = useActionState(
    findGroupAction,
    INITIAL_ACTION_STATE,
  );

  const groupNameError = state.fieldErrors?.groupName?.[0];

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <div>
        <label
          htmlFor="find-group-name"
          className="block text-sm font-medium text-slate-700"
        >
          Nombre o identificador del grupo
        </label>
        <input
          id="find-group-name"
          name="groupName"
          type="text"
          required
          maxLength={64}
          autoComplete="off"
          placeholder="Ej. viaje-a-roma-2026"
          value={groupName}
          onChange={(event) => setGroupName(event.target.value)}
          disabled={isPending}
          aria-invalid={Boolean(groupNameError || state.error)}
          className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs transition placeholder:text-slate-400 focus:border-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-500/20 disabled:bg-slate-100"
        />
        <p className="mt-1.5 text-xs text-slate-500">
          Sin cuentas ni contraseñas: el nombre único del grupo es la clave de acceso.
        </p>
        {groupNameError && (
          <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
            {groupNameError}
          </p>
        )}
      </div>

      {state.error && !groupNameError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
        >
          {state.error}
        </div>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-500/40 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? "Buscando grupo..." : "Entrar al grupo"}
      </button>
    </form>
  );
}
