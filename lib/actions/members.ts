"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { findGroupBySlug } from "../db/groups";
import { addMemberToGroup } from "../db/members";
import { publish } from "../events";
import { isDomainError } from "../types";
import {
  formatZodError,
  groupSlugSchema,
  memberNameSchema,
} from "../validation";
import type { AddMemberActionState } from "./types";

const addMemberFormSchema = z.object({
  groupSlug: groupSlugSchema,
  name: memberNameSchema,
});

function readFormString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function addMemberAction(
  _prevState: AddMemberActionState,
  formData: FormData,
): Promise<AddMemberActionState> {
  const parsed = addMemberFormSchema.safeParse({
    groupSlug: readFormString(formData, "groupSlug"),
    name: readFormString(formData, "name"),
  });

  if (!parsed.success) {
    const formatted = formatZodError(parsed.error);
    return {
      ok: false,
      error: formatted.message,
      fieldErrors: formatted.fieldErrors,
    };
  }

  try {
    const group = await findGroupBySlug(parsed.data.groupSlug);
    if (!group) {
      return {
        ok: false,
        error: "El grupo indicado ya no existe.",
      };
    }

    const member = await addMemberToGroup({
      groupId: group.id,
      name: parsed.data.name,
    });

    publish({
      type: "member_added",
      groupSlug: group.slug,
      timestamp: new Date().toISOString(),
      member,
    });

    revalidatePath(`/grupos/${group.slug}`);

    return {
      ok: true,
      member,
      message: `${member.name} se ha añadido al grupo.`,
      resetKey: member.id,
    };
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
      error: "No se pudo añadir el miembro. Inténtalo de nuevo.",
    };
  }
}
