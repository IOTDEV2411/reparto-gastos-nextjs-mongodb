import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { INITIAL_ACTION_STATE } from "@/lib/actions/types";
import { listExpensesByGroupId } from "@/lib/db/expenses";
import { findGroupBySlug } from "@/lib/db/groups";
import { listMembersByGroupId } from "@/lib/db/members";
import {
  clearAllSubscribersForTests,
  subscribe,
} from "@/lib/events";
import type { GroupEventPayload } from "@/lib/types";
import {
  startMemoryMongo,
  type MemoryMongoHandle,
} from "@/tests/helpers/mongo-memory";

class NextRedirectSignal extends Error {
  public readonly digest: string;
  public readonly destination: string;

  constructor(url: string) {
    super("NEXT_REDIRECT");
    this.name = "NextRedirectSignal";
    this.destination = url;
    this.digest = `NEXT_REDIRECT;replace;${url};303`;
  }
}

const { redirectMock, revalidatePathMock } = vi.hoisted(() => ({
  redirectMock: vi.fn((url: string): never => {
    throw new NextRedirectSignal(url);
  }),
  revalidatePathMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

import {
  addExpenseAction,
  deleteExpenseAction,
} from "@/lib/actions/expenses";
import { createGroupAction, findGroupAction } from "@/lib/actions/groups";
import { addMemberAction } from "@/lib/actions/members";

function makeFormData(entries: Record<string, string>): FormData {
  const formData = new FormData();
  for (const [key, value] of Object.entries(entries)) {
    formData.set(key, value);
  }
  return formData;
}

describe("Integración Server Actions (lib/actions/*)", () => {
  let mongo: MemoryMongoHandle;

  beforeAll(async () => {
    mongo = await startMemoryMongo("reparto_gastos_actions_test");
  });

  beforeEach(async () => {
    await mongo.clearCollections();
    clearAllSubscribersForTests();
    redirectMock.mockClear();
    revalidatePathMock.mockClear();
  });

  afterAll(async () => {
    await mongo.stop();
  });

  it("createGroupAction propaga NEXT_REDIRECT fuera de try/catch y devuelve error inline en duplicados", async () => {
    await expect(
      createGroupAction(
        INITIAL_ACTION_STATE,
        makeFormData({
          name: "Viaje a París",
          description: "Escapada de otoño",
        }),
      ),
    ).rejects.toSatisfy((error: unknown) => {
      return (
        error instanceof NextRedirectSignal &&
        error.message === "NEXT_REDIRECT" &&
        error.destination === "/grupos/viaje-a-paris"
      );
    });

    const persisted = await findGroupBySlug("viaje-a-paris");
    expect(persisted).not.toBeNull();
    expect(persisted?.name).toBe("Viaje a París");

    // Duplicado -> error inline, sin redirect
    redirectMock.mockClear();
    const dupState = await createGroupAction(
      INITIAL_ACTION_STATE,
      makeFormData({ name: "viaje-a-paris", description: "" }),
    );
    expect(dupState.ok).toBe(false);
    expect(dupState.error).toContain("viaje-a-paris");
    expect(dupState.fieldErrors?.name).toBeDefined();
    expect(redirectMock).not.toHaveBeenCalled();

    // Validación vacía -> error inline
    const invalidState = await createGroupAction(
      INITIAL_ACTION_STATE,
      makeFormData({ name: " ", description: "" }),
    );
    expect(invalidState.ok).toBe(false);
    expect(invalidState.fieldErrors?.name).toBeDefined();
  });

  it("findGroupAction propaga NEXT_REDIRECT si el grupo existe y devuelve error inline si no existe", async () => {
    await expect(
      createGroupAction(
        INITIAL_ACTION_STATE,
        makeFormData({ name: "Cena Equipo", description: "" }),
      ),
    ).rejects.toBeInstanceOf(NextRedirectSignal);

    redirectMock.mockClear();

    await expect(
      findGroupAction(
        INITIAL_ACTION_STATE,
        makeFormData({ groupName: "Cena Equipo" }),
      ),
    ).rejects.toSatisfy((error: unknown) => {
      return (
        error instanceof NextRedirectSignal &&
        error.destination === "/grupos/cena-equipo"
      );
    });

    redirectMock.mockClear();
    const missing = await findGroupAction(
      INITIAL_ACTION_STATE,
      makeFormData({ groupName: "grupo-que-no-existe" }),
    );
    expect(missing.ok).toBe(false);
    expect(missing.error).toBe("No encontramos ningún grupo con ese nombre.");
    expect(missing.fieldErrors?.groupName).toEqual([
      "No encontramos ningún grupo con ese nombre.",
    ]);
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("addMemberAction, addExpenseAction y deleteExpenseAction persisten, emiten SSE, revalidan y bloquean accesos cruzados", async () => {
    // Crear dos grupos (A y B)
    await expect(
      createGroupAction(
        INITIAL_ACTION_STATE,
        makeFormData({ name: "Grupo Alfa", description: "" }),
      ),
    ).rejects.toBeInstanceOf(NextRedirectSignal);

    await expect(
      createGroupAction(
        INITIAL_ACTION_STATE,
        makeFormData({ name: "Grupo Beta", description: "" }),
      ),
    ).rejects.toBeInstanceOf(NextRedirectSignal);

    const groupA = (await findGroupBySlug("grupo-alfa"))!;
    const groupB = (await findGroupBySlug("grupo-beta"))!;

    const eventsA: GroupEventPayload[] = [];
    const unsubscribeA = subscribe(groupA.slug, (event) => eventsA.push(event));

    try {
      // 1) Añadir miembros a Alfa y Beta
      const addAna = await addMemberAction(
        INITIAL_ACTION_STATE,
        makeFormData({ groupSlug: groupA.slug, name: "Ana" }),
      );
      expect(addAna.ok).toBe(true);
      expect(addAna.member?.name).toBe("Ana");
      expect(revalidatePathMock).toHaveBeenCalledWith("/grupos/grupo-alfa");
      expect(eventsA).toHaveLength(1);
      expect(eventsA[0].type).toBe("member_added");
      expect(eventsA[0].member?.id).toBe(addAna.member?.id);

      // Duplicado en Alfa rechazado
      const dupAna = await addMemberAction(
        INITIAL_ACTION_STATE,
        makeFormData({ groupSlug: groupA.slug, name: "  ana  " }),
      );
      expect(dupAna.ok).toBe(false);
      expect(dupAna.fieldErrors?.name).toBeDefined();

      const addLuisB = await addMemberAction(
        INITIAL_ACTION_STATE,
        makeFormData({ groupSlug: groupB.slug, name: "Luis" }),
      );
      expect(addLuisB.ok).toBe(true);

      // 2) Añadir gasto en Alfa rechazando paidBy perteneciente a Beta
      const crossPayer = await addExpenseAction(
        INITIAL_ACTION_STATE,
        makeFormData({
          groupSlug: groupA.slug,
          description: "Intento cruzado",
          amount: "15,00",
          paidBy: addLuisB.member!.id,
        }),
      );
      expect(crossPayer.ok).toBe(false);
      expect(crossPayer.fieldErrors?.paidBy).toBeDefined();
      expect(eventsA).toHaveLength(1); // sin evento publicado

      // Importe inválido rechazado
      const badAmount = await addExpenseAction(
        INITIAL_ACTION_STATE,
        makeFormData({
          groupSlug: groupA.slug,
          description: "Cena",
          amount: "1.000,50",
          paidBy: addAna.member!.id,
        }),
      );
      expect(badAmount.ok).toBe(false);
      expect(badAmount.fieldErrors?.amount).toBeDefined();

      // Gasto válido en Alfa
      revalidatePathMock.mockClear();
      const addedExpense = await addExpenseAction(
        INITIAL_ACTION_STATE,
        makeFormData({
          groupSlug: groupA.slug,
          description: "Cena tapas",
          amount: "19,99",
          paidBy: addAna.member!.id,
        }),
      );
      expect(addedExpense.ok).toBe(true);
      expect(addedExpense.expense?.amountCents).toBe(1999);
      expect(revalidatePathMock).toHaveBeenCalledWith("/grupos/grupo-alfa");
      expect(eventsA).toHaveLength(2);
      expect(eventsA[1].type).toBe("expense_added");
      expect(eventsA[1].expense?.id).toBe(addedExpense.expense?.id);

      // 3) Borrado cruzado desde Beta sobre un gasto de Alfa -> rechazado
      const crossDelete = await deleteExpenseAction(
        INITIAL_ACTION_STATE,
        makeFormData({
          groupSlug: groupB.slug,
          expenseId: addedExpense.expense!.id,
        }),
      );
      expect(crossDelete.ok).toBe(false);
      expect(await listExpensesByGroupId(groupA.id)).toHaveLength(1);

      // 4) Borrado legítimo desde Alfa -> elimina, publica expense_deleted y revalida
      revalidatePathMock.mockClear();
      const deleted = await deleteExpenseAction(
        INITIAL_ACTION_STATE,
        makeFormData({
          groupSlug: groupA.slug,
          expenseId: addedExpense.expense!.id,
        }),
      );
      expect(deleted.ok).toBe(true);
      expect(deleted.expenseId).toBe(addedExpense.expense!.id);
      expect(revalidatePathMock).toHaveBeenCalledWith("/grupos/grupo-alfa");
      expect(eventsA).toHaveLength(3);
      expect(eventsA[2].type).toBe("expense_deleted");
      expect(eventsA[2].deletedExpenseId).toBe(addedExpense.expense!.id);
      expect(await listExpensesByGroupId(groupA.id)).toHaveLength(0);
      expect(await listMembersByGroupId(groupA.id)).toHaveLength(1);
    } finally {
      unsubscribeA();
    }
  });
});
