import type { ExpenseDto, MemberDto } from "../types";

export interface BaseActionState {
  ok: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string[]>;
  resetKey?: string;
}

export type GroupActionState = BaseActionState;

export interface AddMemberActionState extends BaseActionState {
  member?: MemberDto;
}

export interface AddExpenseActionState extends BaseActionState {
  expense?: ExpenseDto;
}

export interface DeleteExpenseActionState extends BaseActionState {
  expenseId?: string;
}

export const INITIAL_ACTION_STATE: BaseActionState = {
  ok: false,
};
