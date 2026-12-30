import { MongoClient, type Db } from "mongodb";
import { getEnv } from "./env";

const SERVER_SELECTION_TIMEOUT_MS = 5000;

interface MongoGlobalCache {
  uri: string | null;
  clientPromise: Promise<MongoClient> | null;
  client: MongoClient | null;
  dbName: string | null;
  db: Db | null;
}

declare global {
  var __repartoGastosMongo: MongoGlobalCache | undefined;
}

function getCache(): MongoGlobalCache {
  if (!globalThis.__repartoGastosMongo) {
    globalThis.__repartoGastosMongo = {
      uri: null,
      clientPromise: null,
      client: null,
      dbName: null,
      db: null,
    };
  }
  return globalThis.__repartoGastosMongo;
}

/**
 * Devuelve el cliente singleton de MongoDB almacenado en `globalThis` (seguro
 * ante HMR en desarrollo). Si la conexión inicial falla, limpia la promesa
 * cacheada para permitir reintentos posteriores.
 */
export async function getMongoClient(): Promise<MongoClient> {
  const { MONGODB_URI } = getEnv();
  const cache = getCache();

  if (cache.clientPromise && cache.uri === MONGODB_URI) {
    return cache.clientPromise;
  }

  if (cache.client && cache.uri !== MONGODB_URI) {
    await closeMongoClient();
  }

  const client = new MongoClient(MONGODB_URI, {
    serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
  });

  cache.uri = MONGODB_URI;
  cache.db = null;
  cache.dbName = null;

  const connectPromise = client
    .connect()
    .then((connectedClient) => {
      cache.client = connectedClient;
      return connectedClient;
    })
    .catch(async (error: unknown) => {
      if (cache.clientPromise === connectPromise) {
        cache.uri = null;
        cache.clientPromise = null;
        cache.client = null;
        cache.dbName = null;
        cache.db = null;
      }
      try {
        await client.close();
      } catch {
        // Ignorar error de cierre tras un fallo de conexión inicial.
      }
      throw error;
    });

  cache.clientPromise = connectPromise;
  return connectPromise;
}

/**
 * Devuelve la instancia `Db` cacheada para el cliente y nombre de base de datos
 * actuales, garantizando identidad de objeto estable para `WeakMap` de índices.
 */
export async function getDb(): Promise<Db> {
  const { MONGODB_DB } = getEnv();
  const client = await getMongoClient();
  const cache = getCache();

  if (cache.db && cache.dbName === MONGODB_DB && cache.client === client) {
    return cache.db;
  }

  const db = client.db(MONGODB_DB);
  cache.db = db;
  cache.dbName = MONGODB_DB;
  return db;
}

/**
 * Ejecuta un ping real contra MongoDB (`{ ping: 1 }`) sin exponer URI ni
 * credenciales, acotado por `serverSelectionTimeoutMS`.
 */
export async function pingDatabase(): Promise<{ ok: true; latencyMs: number }> {
  const start = Date.now();
  const db = await getDb();
  await db.admin().command({ ping: 1 });
  return {
    ok: true,
    latencyMs: Math.max(0, Date.now() - start),
  };
}

/**
 * Cierra la conexión cacheada y limpia `globalThis`. Utilizado en limpieza de
 * tests de integración y apagado ordenado.
 */
export async function closeMongoClient(): Promise<void> {
  const cache = getCache();
  const clientToClose = cache.client;

  cache.uri = null;
  cache.clientPromise = null;
  cache.client = null;
  cache.dbName = null;
  cache.db = null;

  if (clientToClose) {
    await clientToClose.close();
  }
}
