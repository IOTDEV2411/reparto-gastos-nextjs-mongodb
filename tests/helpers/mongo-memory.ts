import { MongoMemoryServer } from "mongodb-memory-server";
import type { Db } from "mongodb";
import { clearIndexesCacheForTests } from "@/lib/db/indexes";
import { COLLECTIONS } from "@/lib/db/common";
import { closeMongoClient, getDb } from "@/lib/mongodb";

export interface MemoryMongoHandle {
  server: MongoMemoryServer;
  uri: string;
  dbName: string;
  getDb: () => Promise<Db>;
  clearCollections: () => Promise<void>;
  stop: () => Promise<void>;
}

export async function startMemoryMongo(
  dbName: string = "reparto_gastos_test",
): Promise<MemoryMongoHandle> {
  const previousUri = process.env.MONGODB_URI;
  const previousDb = process.env.MONGODB_DB;
  const previousAppUrl = process.env.APP_URL;

  const server = await MongoMemoryServer.create();
  const uri = server.getUri().replace(/\/$/, "");

  await closeMongoClient();
  clearIndexesCacheForTests();

  process.env.MONGODB_URI = uri;
  process.env.MONGODB_DB = dbName;
  process.env.APP_URL = "http://127.0.0.1:3000";

  return {
    server,
    uri,
    dbName,
    getDb: () => getDb(),
    clearCollections: async () => {
      const db = await getDb();
      await Promise.all([
        db.collection(COLLECTIONS.EXPENSES).deleteMany({}),
        db.collection(COLLECTIONS.MEMBERS).deleteMany({}),
        db.collection(COLLECTIONS.GROUPS).deleteMany({}),
      ]);
    },
    stop: async () => {
      await closeMongoClient();
      clearIndexesCacheForTests();
      await server.stop();

      if (previousUri === undefined) {
        delete process.env.MONGODB_URI;
      } else {
        process.env.MONGODB_URI = previousUri;
      }

      if (previousDb === undefined) {
        delete process.env.MONGODB_DB;
      } else {
        process.env.MONGODB_DB = previousDb;
      }

      if (previousAppUrl === undefined) {
        delete process.env.APP_URL;
      } else {
        process.env.APP_URL = previousAppUrl;
      }
    },
  };
}
