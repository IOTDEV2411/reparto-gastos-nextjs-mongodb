import { MongoServerError, ObjectId } from "mongodb";
import {
  DomainError,
  type ExpenseDoc,
  type ExpenseDto,
  type GroupDoc,
  type GroupDto,
  type MemberDoc,
  type MemberDto,
} from "../types";
import { OBJECT_ID_HEX_REGEX } from "../validation";

export const COLLECTIONS = {
  GROUPS: "groups",
  MEMBERS: "members",
  EXPENSES: "expenses",
} as const;

/**
 * Convierte una cadena a `ObjectId` validando formato hexadecimal estricto de
 * 24 caracteres. Nunca expone errores crudos de BSON al cliente.
 */
export function parseObjectId(value: string, fieldName: string): ObjectId {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!OBJECT_ID_HEX_REGEX.test(trimmed) || !ObjectId.isValid(trimmed)) {
    throw new DomainError(
      "INVALID_ID",
      "El identificador proporcionado no es válido.",
      { [fieldName]: ["Identificador con formato no válido."] },
    );
  }
  return new ObjectId(trimmed);
}

export function isMongoDuplicateKeyError(error: unknown): boolean {
  if (error instanceof MongoServerError && error.code === 11000) {
    return true;
  }
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

export function mapGroupDocToDto(doc: GroupDoc): GroupDto {
  return {
    id: doc._id.toHexString(),
    slug: doc.slug,
    name: doc.name,
    description: doc.description,
    createdAt: doc.createdAt.toISOString(),
  };
}

export function mapMemberDocToDto(doc: MemberDoc): MemberDto {
  return {
    id: doc._id.toHexString(),
    groupId: doc.groupId.toHexString(),
    name: doc.name,
    createdAt: doc.createdAt.toISOString(),
  };
}

export function mapExpenseDocToDto(doc: ExpenseDoc): ExpenseDto {
  return {
    id: doc._id.toHexString(),
    groupId: doc.groupId.toHexString(),
    amountCents: doc.amountCents,
    description: doc.description,
    paidBy: doc.paidBy.toHexString(),
    createdAt: doc.createdAt.toISOString(),
  };
}
