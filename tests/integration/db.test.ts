import { ObjectId } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { COLLECTIONS } from "@/lib/db/common";
import {
  addExpenseToGroup,
  deleteExpenseFromGroup,
  listExpensesByGroupId,
} from "@/lib/db/expenses";
import {
  createGroup,
  findGroupBySlug,
  listGroupSnapshotBySlug,
} from "@/lib/db/groups";
import { clearIndexesCacheForTests, ensureIndexes } from "@/lib/db/indexes";
import { addMemberToGroup, listMembersByGroupId } from "@/lib/db/members";
import { pingDatabase } from "@/lib/mongodb";
import { DomainError } from "@/lib/types";
import {
  startMemoryMongo,
  type MemoryMongoHandle,
} from "@/tests/helpers/mongo-memory";

function assertStrictlySerializablePlainValue(value: unknown, path = "$"): void {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return;
  }

  expect(value, `${path} no debe ser ObjectId`).not.toBeInstanceOf(ObjectId);
  expect(value, `${path} no debe ser Date`).not.toBeInstanceOf(Date);
  expect(value, `${path} no debe ser Map`).not.toBeInstanceOf(Map);
  expect(value, `${path} no debe ser Set`).not.toBeInstanceOf(Set);

  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      assertStrictlySerializablePlainValue(item, `${path}[${index}]`),
    );
    return;
  }

  expect(typeof value, `${path} debe ser objeto plano`).toBe("object");
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    assertStrictlySerializablePlainValue(nested, `${path}.${key}`);
  }
}

describe("Integración lib/db/* y lib/mongodb contra mongodb-memory-server", () => {
  let mongo: MemoryMongoHandle;

  beforeAll(async () => {
    mongo = await startMemoryMongo("reparto_gastos_integration");
  });

  beforeEach(async () => {
    await mongo.clearCollections();
  });

  afterAll(async () => {
    await mongo.stop();
  });

  it("responde pingDatabase() y crea índices requeridos de forma idempotente", async () => {
    const ping = await pingDatabase();
    expect(ping.ok).toBe(true);
    expect(ping.latencyMs).toBeGreaterThanOrEqual(0);

    const db = await mongo.getDb();
    clearIndexesCacheForTests();
    await ensureIndexes(db);
    await ensureIndexes(db); // idempotente (desde caché y sin error)

    const groupIndexes = await db.collection(COLLECTIONS.GROUPS).indexes();
    const memberIndexes = await db.collection(COLLECTIONS.MEMBERS).indexes();
    const expenseIndexes = await db.collection(COLLECTIONS.EXPENSES).indexes();

    expect(
      groupIndexes.some(
        (idx) => idx.name === "idx_groups_slug_unique" && idx.unique === true,
      ),
    ).toBe(true);
    expect(
      memberIndexes.some(
        (idx) =>
          idx.name === "idx_members_group_normalized_name_unique" &&
          idx.unique === true,
      ),
    ).toBe(true);
    expect(
      expenseIndexes.some((idx) => idx.name === "idx_expenses_group_created_at"),
    ).toBe(true);
  });

  it("rechaza slugs de grupo duplicados con DomainError(GROUP_ALREADY_EXISTS)", async () => {
    const first = await createGroup({
      name: "Viaje a Roma",
      description: "Puente de mayo",
    });
    expect(first.slug).toBe("viaje-a-roma");

    await expect(
      createGroup({ name: "  viaje-a-roma  ", description: "Duplicado" }),
    ).rejects.toSatisfy((error: unknown) => {
      return (
        error instanceof DomainError &&
        error.code === "GROUP_ALREADY_EXISTS" &&
        error.statusCode === 409
      );
    });

    const found = await findGroupBySlug("VIAJE A ROMA");
    expect(found?.id).toBe(first.id);
    expect(await findGroupBySlug("no-existe-este-grupo")).toBeNull();
    expect(await findGroupBySlug("!!!")).toBeNull();
  });

  it("rechaza miembros duplicados sin sensibilidad a mayúsculas/espacios en el mismo grupo, pero permite el mismo nombre en otro grupo", async () => {
    const groupA = await createGroup({ name: "Grupo A" });
    const groupB = await createGroup({ name: "Grupo B" });

    const ana = await addMemberToGroup({
      groupId: groupA.id,
      name: "  Ana   López ",
    });
    expect(ana.name).toBe("Ana López");
    expect(ana.groupId).toBe(groupA.id);

    await expect(
      addMemberToGroup({ groupId: groupA.id, name: "ana lópez" }),
    ).rejects.toSatisfy((error: unknown) => {
      return (
        error instanceof DomainError &&
        error.code === "MEMBER_ALREADY_EXISTS" &&
        error.statusCode === 409
      );
    });

    const anaInB = await addMemberToGroup({
      groupId: groupB.id,
      name: "Ana López",
    });
    expect(anaInB.groupId).toBe(groupB.id);
    expect(anaInB.id).not.toBe(ana.id);
  });

  it("valida pertenencia de paidBy y rechaza borrado cruzado entre grupos e IDs inválidos", async () => {
    const groupA = await createGroup({ name: "Viaje Norte" });
    const groupB = await createGroup({ name: "Viaje Sur" });

    const anaA = await addMemberToGroup({ groupId: groupA.id, name: "Ana" });
    const luisB = await addMemberToGroup({ groupId: groupB.id, name: "Luis" });

    // paidBy perteneciente a otro grupo -> MEMBER_NOT_IN_GROUP (422)
    await expect(
      addExpenseToGroup({
        groupId: groupA.id,
        description: "Gasolina",
        amountCents: 3500,
        paidBy: luisB.id,
      }),
    ).rejects.toSatisfy((error: unknown) => {
      return (
        error instanceof DomainError &&
        error.code === "MEMBER_NOT_IN_GROUP" &&
        error.statusCode === 422
      );
    });

    // ObjectId inválido -> DomainError('INVALID_ID'), nunca error crudo de BSON
    await expect(
      addExpenseToGroup({
        groupId: "id-roto",
        description: "Café",
        amountCents: 300,
        paidBy: anaA.id,
      }),
    ).rejects.toSatisfy((error: unknown) => {
      return (
        error instanceof DomainError &&
        error.code === "INVALID_ID" &&
        error.statusCode === 400
      );
    });

    const expenseA = await addExpenseToGroup({
      groupId: groupA.id,
      description: "Hotel",
      amountCents: 12000,
      paidBy: anaA.id,
    });
    expect(expenseA.amountCents).toBe(12000);
    expect(expenseA.paidBy).toBe(anaA.id);

    // Intento de borrar el gasto de groupA indicando groupB -> EXPENSE_NOT_FOUND
    await expect(
      deleteExpenseFromGroup({
        groupId: groupB.id,
        expenseId: expenseA.id,
      }),
    ).rejects.toSatisfy((error: unknown) => {
      return (
        error instanceof DomainError &&
        error.code === "EXPENSE_NOT_FOUND" &&
        error.statusCode === 404
      );
    });

    // El gasto de groupA sigue intacto.
    expect(await listExpensesByGroupId(groupA.id)).toHaveLength(1);

    // Borrado legítimo dentro de su grupo.
    const deleted = await deleteExpenseFromGroup({
      groupId: groupA.id,
      expenseId: expenseA.id,
    });
    expect(deleted).toEqual({ deletedExpenseId: expenseA.id });
    expect(await listExpensesByGroupId(groupA.id)).toHaveLength(0);
  });

  it("listGroupSnapshotBySlug devuelve DTOs estrictamente serializables (sin ObjectId/Date/Map) y settlement calculado", async () => {
    const group = await createGroup({
      name: "Cena Fin de Máster",
      description: "Restaurante centro",
    });

    const ana = await addMemberToGroup({ groupId: group.id, name: "Ana" });
    const bruno = await addMemberToGroup({ groupId: group.id, name: "Bruno" });
    const clara = await addMemberToGroup({ groupId: group.id, name: "Clara" });

    await addExpenseToGroup({
      groupId: group.id,
      description: "Tapas",
      amountCents: 1000,
      paidBy: ana.id,
    });

    const members = await listMembersByGroupId(group.id);
    expect(members.map((m) => m.id)).toEqual([ana.id, bruno.id, clara.id]);

    const snapshot = await listGroupSnapshotBySlug("cena-fin-de-master");
    expect(snapshot).not.toBeNull();
    if (!snapshot) return;

    assertStrictlySerializablePlainValue(snapshot);
    expect(JSON.parse(JSON.stringify(snapshot))).toEqual(snapshot);

    expect(snapshot.group.slug).toBe("cena-fin-de-master");
    expect(snapshot.members).toHaveLength(3);
    expect(snapshot.expenses).toHaveLength(1);
    expect(snapshot.settlement.totalExpensesCents).toBe(1000);
    expect(snapshot.settlement.transactions).toHaveLength(2);
    expect(
      snapshot.settlement.balances.reduce((acc, b) => acc + b.netCents, 0),
    ).toBe(0);

    expect(await listGroupSnapshotBySlug("grupo-inexistente")).toBeNull();
  });
});
