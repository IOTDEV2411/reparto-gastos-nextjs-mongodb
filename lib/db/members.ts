import { ObjectId, type Db } from "mongodb";
import { getDb } from "../mongodb";
import {
  DomainError,
  type GroupDoc,
  type MemberDoc,
  type MemberDto,
} from "../types";
import {
  formatZodError,
  memberNameSchema,
  normalizeMemberName,
} from "../validation";
import {
  COLLECTIONS,
  isMongoDuplicateKeyError,
  mapMemberDocToDto,
  parseObjectId,
} from "./common";
import { ensureIndexes } from "./indexes";

export interface AddMemberParams {
  groupId: string;
  name: string;
}

export async function addMemberToGroup(
  input: AddMemberParams,
  providedDb?: Db,
): Promise<MemberDto> {
  const groupObjectId = parseObjectId(input.groupId, "groupId");
  const parsedName = memberNameSchema.safeParse(input.name);

  if (!parsedName.success) {
    const formatted = formatZodError(parsedName.error);
    throw new DomainError("VALIDATION_ERROR", formatted.message, {
      name: [formatted.message],
    });
  }

  const db = providedDb ?? (await getDb());
  await ensureIndexes(db);

  const groupExists = await db
    .collection<GroupDoc>(COLLECTIONS.GROUPS)
    .findOne({ _id: groupObjectId }, { projection: { _id: 1 } });

  if (!groupExists) {
    throw new DomainError("GROUP_NOT_FOUND", "El grupo indicado no existe.");
  }

  const displayName = parsedName.data;
  const doc: MemberDoc = {
    _id: new ObjectId(),
    groupId: groupObjectId,
    name: displayName,
    normalizedName: normalizeMemberName(displayName),
    createdAt: new Date(),
  };

  try {
    await db.collection<MemberDoc>(COLLECTIONS.MEMBERS).insertOne(doc);
  } catch (error: unknown) {
    if (isMongoDuplicateKeyError(error)) {
      throw new DomainError(
        "MEMBER_ALREADY_EXISTS",
        `El miembro "${displayName}" ya existe en este grupo.`,
        {
          name: [`El miembro "${displayName}" ya existe en este grupo.`],
        },
      );
    }
    throw new DomainError(
      "DATABASE_ERROR",
      "No se pudo añadir el miembro al grupo.",
    );
  }

  return mapMemberDocToDto(doc);
}

export async function listMembersByGroupId(
  groupId: string,
  providedDb?: Db,
): Promise<MemberDto[]> {
  const groupObjectId = parseObjectId(groupId, "groupId");
  const db = providedDb ?? (await getDb());
  await ensureIndexes(db);

  const docs = await db
    .collection<MemberDoc>(COLLECTIONS.MEMBERS)
    .find({ groupId: groupObjectId })
    .sort({ createdAt: 1, _id: 1 })
    .toArray();

  return docs.map(mapMemberDocToDto);
}
