import type { Db } from "mongodb";
import { COLLECTIONS } from "./common";

declare global {
  var __repartoGastosIndexesCache: WeakMap<Db, Promise<void>> | undefined;
}

function getIndexesCache(): WeakMap<Db, Promise<void>> {
  if (!globalThis.__repartoGastosIndexesCache) {
    globalThis.__repartoGastosIndexesCache = new WeakMap<Db, Promise<void>>();
  }
  return globalThis.__repartoGastosIndexesCache;
}

/**
 * Crea de forma idempotente los índices requeridos por el dominio, cacheando
 * la promesa por instancia `Db` sobre `globalThis` y limpiándola en caso de
 * error para permitir reintentos posteriores.
 */
export function ensureIndexes(db: Db): Promise<void> {
  const cache = getIndexesCache();
  const cachedPromise = cache.get(db);
  if (cachedPromise) {
    return cachedPromise;
  }

  const creationPromise = Promise.all([
    db
      .collection(COLLECTIONS.GROUPS)
      .createIndex({ slug: 1 }, { unique: true, name: "idx_groups_slug_unique" }),
    db
      .collection(COLLECTIONS.MEMBERS)
      .createIndex(
        { groupId: 1, normalizedName: 1 },
        { unique: true, name: "idx_members_group_normalized_name_unique" },
      ),
    db
      .collection(COLLECTIONS.EXPENSES)
      .createIndex(
        { groupId: 1, createdAt: 1 },
        { name: "idx_expenses_group_created_at" },
      ),
  ])
    .then(() => undefined)
    .catch((error: unknown) => {
      cache.delete(db);
      throw error;
    });

  cache.set(db, creationPromise);
  return creationPromise;
}

/**
 * Reinicia la caché de índices (útil al recrear bases de datos en tests).
 */
export function clearIndexesCacheForTests(): void {
  globalThis.__repartoGastosIndexesCache = new WeakMap<Db, Promise<void>>();
}
