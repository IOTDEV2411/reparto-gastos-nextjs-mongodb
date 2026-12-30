import type { ObjectId } from "mongodb";

/**
 * Documentos internos persistidos en MongoDB.
 * Nunca deben cruzarse directamente hacia componentes `'use client'`.
 */
export interface GroupDoc {
  _id: ObjectId;
  slug: string;
  name: string;
  description: string;
  createdAt: Date;
}

export interface MemberDoc {
  _id: ObjectId;
  groupId: ObjectId;
  name: string;
  normalizedName: string;
  createdAt: Date;
}

export interface ExpenseDoc {
  _id: ObjectId;
  groupId: ObjectId;
  amountCents: number;
  description: string;
  paidBy: ObjectId;
  createdAt: Date;
}

/**
 * DTOs estrictamente serializables para la frontera Server -> Client.
 * Todos los identificadores son `string` y las fechas son ISO-8601 `string`.
 */
export interface GroupDto {
  id: string;
  slug: string;
  name: string;
  description: string;
  createdAt: string;
}

export interface MemberDto {
  id: string;
  groupId: string;
  name: string;
  createdAt: string;
}

export interface ExpenseDto {
  id: string;
  groupId: string;
  amountCents: number;
  description: string;
  paidBy: string;
  createdAt: string;
}

export interface MemberBalanceDto {
  memberId: string;
  name: string;
  paidCents: number;
  shareCents: number;
  netCents: number;
}

export interface SettlementTransactionDto {
  fromMemberId: string;
  fromName: string;
  toMemberId: string;
  toName: string;
  amountCents: number;
}

export interface GroupSettlementDto {
  totalExpensesCents: number;
  balances: MemberBalanceDto[];
  transactions: SettlementTransactionDto[];
}

export interface GroupSnapshotDto {
  group: GroupDto;
  members: MemberDto[];
  expenses: ExpenseDto[];
  settlement: GroupSettlementDto;
}

/**
 * Tipos de eventos en vivo emitidos por el EventBus y el endpoint SSE.
 */
export type GroupEventType =
  | "connected"
  | "member_added"
  | "expense_added"
  | "expense_deleted";

export interface GroupEventPayload {
  type: GroupEventType;
  groupSlug: string;
  timestamp: string;
  member?: MemberDto;
  expense?: ExpenseDto;
  deletedExpenseId?: string;
}

/**
 * Códigos de error de dominio estables y seguros para el cliente.
 * Evitan filtrar errores crudos de MongoDB/BSON hacia la UI o API.
 */
export type DomainErrorCode =
  | "VALIDATION_ERROR"
  | "GROUP_ALREADY_EXISTS"
  | "GROUP_NOT_FOUND"
  | "MEMBER_ALREADY_EXISTS"
  | "MEMBER_NOT_IN_GROUP"
  | "EXPENSE_NOT_FOUND"
  | "INVALID_ID"
  | "DATABASE_ERROR";

export const DOMAIN_ERROR_STATUS: Record<DomainErrorCode, number> = {
  VALIDATION_ERROR: 400,
  INVALID_ID: 400,
  GROUP_NOT_FOUND: 404,
  EXPENSE_NOT_FOUND: 404,
  GROUP_ALREADY_EXISTS: 409,
  MEMBER_ALREADY_EXISTS: 409,
  MEMBER_NOT_IN_GROUP: 422,
  DATABASE_ERROR: 500,
};

export class DomainError extends Error {
  public readonly code: DomainErrorCode;
  public readonly statusCode: number;
  public readonly fieldErrors?: Record<string, string[]>;

  constructor(
    code: DomainErrorCode,
    message: string,
    fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = "DomainError";
    this.code = code;
    this.statusCode = DOMAIN_ERROR_STATUS[code];
    this.fieldErrors = fieldErrors;
  }
}

export function isDomainError(error: unknown): error is DomainError {
  return error instanceof DomainError;
}
