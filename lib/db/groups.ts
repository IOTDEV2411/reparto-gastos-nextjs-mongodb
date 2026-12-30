import { ObjectId, type Db } from "mongodb";
import { getDb } from "../mongodb";
import { calculateGroupSettlement } from "../settlement";
import {
  DomainError,
  type GroupDoc,
  type GroupDto,
  type GroupSnapshotDto,
} from "../types";
import {
  GROUP_SLUG_REGEX,
  createGroupInputSchema,
  formatZodError,
  normalizeGroupSlug,
} from "../validation";
import {
  COLLECTIONS,
  isMongoDuplicateKeyError,
  mapGroupDocToDto,
} from "./common";
import { listExpensesByGroupId } from "./expenses";
import { ensureIndexes } from "./indexes";
import { listMembersByGroupId } from "./members";

export interface CreateGroupParams {
  name: string;
  description?: string;
}

export async function createGroup(
  input: CreateGroupParams,
  providedDb?: Db,
): Promise<GroupDto> {
  const parsed = createGroupInputSchema.safeParse({
    name: input.name,
    description: input.description ?? "",
  });

  if (!parsed.success) {
    const formatted = formatZodError(parsed.error);
    throw new DomainError(
      "VALIDATION_ERROR",
      formatted.message,
      formatted.fieldErrors,
    );
  }

  const db = providedDb ?? (await getDb());
  await ensureIndexes(db);

  const doc: GroupDoc = {
    _id: new ObjectId(),
    slug: parsed.data.slug,
    name: parsed.data.name,
    description: parsed.data.description,
    createdAt: new Date(),
  };

  try {
    await db.collection<GroupDoc>(COLLECTIONS.GROUPS).insertOne(doc);
  } catch (error: unknown) {
    if (isMongoDuplicateKeyError(error)) {
      throw new DomainError(
        "GROUP_ALREADY_EXISTS",
        `Ya existe un grupo con el identificador "${parsed.data.slug}".`,
        {
          name: [
            `Ya existe un grupo con el identificador "${parsed.data.slug}".`,
          ],
        },
      );
    }
    throw new DomainError(
      "DATABASE_ERROR",
      "No se pudo crear el grupo en la base de datos.",
    );
  }

  return mapGroupDocToDto(doc);
}

export async function findGroupBySlug(
  rawSlug: string,
  providedDb?: Db,
): Promise<GroupDto | null> {
  const slug = normalizeGroupSlug(rawSlug);
  if (!GROUP_SLUG_REGEX.test(slug)) {
    return null;
  }

  const db = providedDb ?? (await getDb());
  await ensureIndexes(db);

  const doc = await db
    .collection<GroupDoc>(COLLECTIONS.GROUPS)
    .findOne({ slug });

  return doc ? mapGroupDocToDto(doc) : null;
}

export async function listGroupSnapshotBySlug(
  rawSlug: string,
  providedDb?: Db,
): Promise<GroupSnapshotDto | null> {
  const db = providedDb ?? (await getDb());
  const group = await findGroupBySlug(rawSlug, db);
  if (!group) {
    return null;
  }

  const [members, expenses] = await Promise.all([
    listMembersByGroupId(group.id, db),
    listExpensesByGroupId(group.id, db),
  ]);

  const settlement = calculateGroupSettlement(members, expenses);

  return {
    group,
    members,
    expenses,
    settlement,
  };
}
