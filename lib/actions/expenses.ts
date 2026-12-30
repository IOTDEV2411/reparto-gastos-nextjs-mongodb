"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { addExpenseToGroup, deleteExpenseFromGroup } from "../db/expenses";
import { findGroupBySlug } from "../db/groups";
import { publish } from "../events";
import { isDomainError } from "../types";
import {
  expenseAmountSchema,
  expenseDescriptionSchema,
  formatZodError,
  groupSlugSchema,
  objectIdSchema,
} from "../validation";
import type {
  AddExpenseActionState,
  DeleteExpenseActionState,
} from "./types";

const addExpenseFormSchema = z.object({
  groupSlug: groupSlugSchema,
  description: expenseDescriptionSchema,
  amount: expenseAmountSchema,
  paidBy: objectIdSchema,
});

const deleteExpenseFormSchema = z.object({
  groupSlug: groupSlugSchema,
  expenseId: objectIdSchema,
});

function readFormString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function addExpenseAction(
  _prevState: AddExpenseActionState,
  formData: FormData,
): Promise<AddExpenseActionState> {
  const parsed = addExpenseFormSchema.safeParse({
    groupSlug: readFormString(formData, "groupSlug"),
    description: readFormString(formData, "description"),
    amount: readFormString(formData, "amount"),
    paidBy: readFormString(formData, "paidBy"),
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

    const expense = await addExpenseToGroup({
      groupId: group.id,
      description: parsed.data.description,
      amountCents: parsed.data.amount,
      paidBy: parsed.data.paidBy,
    });

    publish({
      type: "expense_added",
      groupSlug: group.slug,
      timestamp: new Date().toISOString(),
      expense,
    });

    revalidatePath(`/grupos/${group.slug}`);

    return {
      ok: true,
      expense,
      message: "Gasto añadido correctamente.",
      resetKey: expense.id,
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
      error: "No se pudo registrar el gasto. Inténtalo de nuevo.",
    };
  }
}

export async function deleteExpenseAction(
  _prevState: DeleteExpenseActionState,
  formData: FormData,
): Promise<DeleteExpenseActionState> {
  const parsed = deleteExpenseFormSchema.safeParse({
    groupSlug: readFormString(formData, "groupSlug"),
    expenseId: readFormString(formData, "expenseId"),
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

    const { deletedExpenseId } = await deleteExpenseFromGroup({
      groupId: group.id,
      expenseId: parsed.data.expenseId,
    });

    publish({
      type: "expense_deleted",
      groupSlug: group.slug,
      timestamp: new Date().toISOString(),
      deletedExpenseId,
    });

    revalidatePath(`/grupos/${group.slug}`);

    return {
      ok: true,
      expenseId: deletedExpenseId,
      message: "Gasto eliminado.",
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
      error: "No se pudo eliminar el gasto. Inténtalo de nuevo.",
    };
  }
}
