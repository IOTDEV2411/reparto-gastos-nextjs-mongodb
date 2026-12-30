"use client";

import { useActionState, useState } from "react";
import { createGroupAction } from "@/lib/actions/groups";
import { INITIAL_ACTION_STATE } from "@/lib/actions/types";
import { normalizeGroupSlug } from "@/lib/validation";

export function CreateGroupForm() {
  const [state, formAction, isPending] = useActionState(
    createGroupAction,
    INITIAL_ACTION_STATE,
  );
  const [nameInput, setNameInput] = useState("");
  const [descriptionInput, setDescriptionInput] = useState("");

  const previewSlug = normalizeGroupSlug(nameInput);
  const nameError = state.fieldErrors?.name?.[0];
  const descriptionError = state.fieldErrors?.description?.[0];

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <div>
        <label
          htmlFor="create-group-name"
          className="block text-sm font-medium text-slate-700"
        >
          Nombre del grupo
        </label>
        <input
          id="create-group-name"
          name="name"
          type="text"
          required
          maxLength={64}
          autoComplete="off"
          placeholder="Ej. Viaje a Roma 2026"
          value={nameInput}
          onChange={(event) => setNameInput(event.target.value)}
          disabled={isPending}
          aria-invalid={Boolean(nameError)}
          className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs transition placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:bg-slate-100"
        />
        {nameInput.trim().length > 0 && (
          <p className="mt-1.5 text-xs text-slate-500">
            Enlace del grupo:{" "}
            {previewSlug.length >= 2 ? (
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-emerald-700">
                /grupos/{previewSlug}
              </code>
            ) : (
              <span className="text-amber-700">
                introduce al menos 2 letras o números
              </span>
            )}
          </p>
        )}
        {nameError && (
          <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
            {nameError}
          </p>
        )}
      </div>

      <div>
        <label
          htmlFor="create-group-description"
          className="block text-sm font-medium text-slate-700"
        >
          Descripción <span className="font-normal text-slate-400">(opcional)</span>
        </label>
        <input
          id="create-group-description"
          name="description"
          type="text"
          maxLength={200}
          placeholder="Ej. Alojamiento, cenas y transporte del puente"
          value={descriptionInput}
          onChange={(event) => setDescriptionInput(event.target.value)}
          disabled={isPending}
          aria-invalid={Boolean(descriptionError)}
          className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs transition placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:bg-slate-100"
        />
        {descriptionError && (
          <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
            {descriptionError}
          </p>
        )}
      </div>

      {state.error && !nameError && !descriptionError && (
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
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? "Creando grupo..." : "Crear grupo y entrar"}
      </button>
    </form>
  );
}
