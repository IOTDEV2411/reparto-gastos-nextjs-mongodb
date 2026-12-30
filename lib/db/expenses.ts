import { ObjectId, type Db } from "mongodb";
import { getDb } from "../mongodb";
import {
  DomainError,
  type ExpenseDoc,
  type ExpenseDto,
  type GroupDoc,
  type MemberDoc,
} from "../types";
import {
  MAX_EXPENSE_CENTS,
  expenseDescriptionSchema,
  formatZodError,
} from "../validation";
import { COLLECTIONS, mapExpenseDocToDto, parseObjectId } from "./common";
import { ensureIndexes } from "./indexes";

export interface AddExpenseParams {
  groupId: string;
  description: string;
  amountCents: number;
  paidBy: string;
}

export interface DeleteExpenseParams {
  groupId: string;
  expenseId: string;
}

export async function addExpenseToGroup(
  input: AddExpenseParams,
  providedDb?: Db,
): Promise<ExpenseDto> {
  const groupObjectId = parseObjectId(input.groupId, "groupId");
  const paidByObjectId = parseObjectId(input.paidBy, "paidBy");

  const parsedDescription = expenseDescriptionSchema.safeParse(
    input.description,
  );
  if (!parsedDescription.success) {
    const formatted = formatZodError(parsedDescription.error);
    throw new DomainError("VALIDATION_ERROR", formatted.message, {
      description: [formatted.message],
    });
  }

  if (
    !Number.isSafeInteger(input.amountCents) ||
    input.amountCents <= 0 ||
    input.amountCents > MAX_EXPENSE_CENTS
  ) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "El importe debe ser un entero positivo válido en céntimos.",
      {
        amount: ["El importe debe ser mayor que 0 y no superar 1.000.000,00 €."],
      },
    );
  }

  const db = providedDb ?? (await getDb());
  await ensureIndexes(db);

  const groupExists = await db
    .collection<GroupDoc>(COLLECTIONS.GROUPS)
    .findOne({ _id: groupObjectId }, { projection: { _id: 1 } });

  if (!groupExists) {
    throw new DomainError("GROUP_NOT_FOUND", "El grupo indicado no existe.");
  }

  const payer = await db
    .collection<MemberDoc>(COLLECTIONS.MEMBERS)
    .findOne(
      { _id: paidByObjectId, groupId: groupObjectId },
      { projection: { _id: 1 } },
    );

  if (!payer) {
    throw new DomainError(
      "MEMBER_NOT_IN_GROUP",
      "El miembro seleccionado como pagador no pertenece a este grupo.",
      {
        paidBy: [
          "El miembro seleccionado como pagador no pertenece a este grupo.",
        ],
      },
    );
  }

  const doc: ExpenseDoc = {
    _id: new ObjectId(),
    groupId: groupObjectId,
    amountCents: input.amountCents,
    description: parsedDescription.data,
    paidBy: paidByObjectId,
    createdAt: new Date(),
  };

  await db.collection<ExpenseDoc>(COLLECTIONS.EXPENSES).insertOne(doc);
  return mapExpenseDocToDto(doc);
}

export async function listExpensesByGroupId(
  groupId: string,
  providedDb?: Db,
): Promise<ExpenseDto[]> {
  const groupObjectId = parseObjectId(groupId, "groupId");
  const db = providedDb ?? (await getDb());
  await ensureIndexes(db);

  const docs = await db
    .collection<ExpenseDoc>(COLLECTIONS.EXPENSES)
    .find({ groupId: groupObjectId })
    .sort({ createdAt: -1, _id: -1 })
    .toArray();

  return docs.map(mapExpenseDocToDto);
}

export async function deleteExpenseFromGroup(
  input: DeleteExpenseParams,
  providedDb?: Db,
): Promise<{ deletedExpenseId: string }> {
  const groupObjectId = parseObjectId(input.groupId, "groupId");
  const expenseObjectId = parseObjectId(input.expenseId, "expenseId");

  const db = providedDb ?? (await getDb());
  await ensureIndexes(db);

  const result = await db
    .collection<ExpenseDoc>(COLLECTIONS.EXPENSES)
    .deleteOne({ _id: expenseObjectId, groupId: groupObjectId });

  if (result.deletedCount === 0) {
    throw new DomainError(
      "EXPENSE_NOT_FOUND",
      "El gasto indicado no existe en este grupo.",
    );
  }

  return { deletedExpenseId: expenseObjectId.toHexString() };
}
