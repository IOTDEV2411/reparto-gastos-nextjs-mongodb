"use server";

import { redirect } from "next/navigation";
import { createGroup, findGroupBySlug } from "../db/groups";
import { isDomainError } from "../types";
import {
  createGroupInputSchema,
  findGroupInputSchema,
  formatZodError,
} from "../validation";
import type { GroupActionState } from "./types";

function readFormString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function createGroupAction(
  _prevState: GroupActionState,
  formData: FormData,
): Promise<GroupActionState> {
  const parsed = createGroupInputSchema.safeParse({
    name: readFormString(formData, "name"),
    description: readFormString(formData, "description"),
  });

  if (!parsed.success) {
    const formatted = formatZodError(parsed.error);
    return {
      ok: false,
      error: formatted.message,
      fieldErrors: formatted.fieldErrors,
    };
  }

  let createdSlug: string | null = null;

  try {
    const created = await createGroup({
      name: parsed.data.name,
      description: parsed.data.description,
    });
    createdSlug = created.slug;
  } catch (error: unknown) {
    if (isDomainError(error)) {
      return {
        ok: false,
        error: error.message,
        fieldErrors: error.fieldErrors,
      };
    }
    return {
      ok: false,
      error: "No se pudo crear el grupo. Inténtalo de nuevo en unos segundos.",
    };
  }

  // redirect() siempre FUERA de try/catch para no interceptar NEXT_REDIRECT.
  redirect(`/grupos/${createdSlug}`);
}

export async function findGroupAction(
  _prevState: GroupActionState,
  formData: FormData,
): Promise<GroupActionState> {
  const parsed = findGroupInputSchema.safeParse({
    groupName: readFormString(formData, "groupName"),
  });

  if (!parsed.success) {
    const formatted = formatZodError(parsed.error);
    return {
      ok: false,
      error: formatted.message,
      fieldErrors: formatted.fieldErrors,
    };
  }

  let foundSlug: string | null = null;

  try {
    const group = await findGroupBySlug(parsed.data.groupName);
    if (!group) {
      const notFoundMsg = "No encontramos ningún grupo con ese nombre.";
      return {
        ok: false,
        error: notFoundMsg,
        fieldErrors: { groupName: [notFoundMsg] },
      };
    }
    foundSlug = group.slug;
  } catch (error: unknown) {
    if (isDomainError(error)) {
      return {
        ok: false,
        error: error.message,
        fieldErrors: error.fieldErrors,
      };
    }
    return {
      ok: false,
      error: "No se pudo consultar el grupo. Inténtalo de nuevo.",
    };
  }

  // redirect() siempre FUERA de try/catch para no interceptar NEXT_REDIRECT.
  redirect(`/grupos/${foundSlug}`);
}
