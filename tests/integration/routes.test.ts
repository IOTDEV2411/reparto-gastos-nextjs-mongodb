import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getGroupEvents } from "@/app/api/grupos/[groupName]/events/route";
import { GET as getHealth } from "@/app/api/health/route";
import { createGroup } from "@/lib/db/groups";
import {
  clearAllSubscribersForTests,
  closeAllStreams,
  getActiveStreamCount,
  getSubscriberCount,
  publish,
} from "@/lib/events";
import * as mongodb from "@/lib/mongodb";
import {
  startMemoryMongo,
  type MemoryMongoHandle,
} from "@/tests/helpers/mongo-memory";

describe("Integración Route Handlers (/api/health y SSE)", () => {
  let mongo: MemoryMongoHandle;

  beforeAll(async () => {
    mongo = await startMemoryMongo("reparto_gastos_routes_test");
  });

  beforeEach(async () => {
    await mongo.clearCollections();
    clearAllSubscribersForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearAllSubscribersForTests();
  });

  afterAll(async () => {
    await mongo.stop();
  });

  describe("GET /api/health", () => {
    it("devuelve 200 ok cuando MongoDB responde al ping", async () => {
      const response = await getHealth();
      const body = (await response.json()) as Record<string, unknown>;

      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(body.status).toBe("ok");
      expect(body.database).toBe("connected");
      expect(typeof body.timestamp).toBe("string");
    });

    it("devuelve 503 DB_UNAVAILABLE cuando pingDatabase falla y nunca filtra MONGODB_URI", async () => {
      vi.spyOn(mongodb, "pingDatabase").mockRejectedValueOnce(
        new Error("connect ECONNREFUSED mongodb://secret-user:secret-pass@127.0.0.1:27017"),
      );

      const response = await getHealth();
      const rawText = await response.text();
      const body = JSON.parse(rawText) as Record<string, unknown>;

      expect(response.status).toBe(503);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(body.status).toBe("error");
      expect(body.database).toBe("disconnected");
      expect(body.code).toBe("DB_UNAVAILABLE");
      expect(typeof body.timestamp).toBe("string");
      expect(rawText).not.toContain("mongodb://");
      expect(rawText).not.toContain("secret-user");
      expect(rawText).not.toContain("secret-pass");
    });
  });

  describe("GET /api/grupos/[groupName]/events", () => {
    it("devuelve 400 INVALID_SLUG ante slugs inválidos o mal codificados", async () => {
      const badSlugResp = await getGroupEvents(
        new Request("http://127.0.0.1:3000/api/grupos/slug_invalido!/events"),
        { params: Promise.resolve({ groupName: "slug_invalido!" }) },
      );
      expect(badSlugResp.status).toBe(400);
      expect(await badSlugResp.json()).toMatchObject({
        status: "error",
        code: "INVALID_SLUG",
      });

      const symbolsResp = await getGroupEvents(
        new Request("http://127.0.0.1:3000/api/grupos/!!!/events"),
        { params: Promise.resolve({ groupName: "!!!" }) },
      );
      expect(symbolsResp.status).toBe(400);
      expect(await symbolsResp.json()).toMatchObject({
        status: "error",
        code: "INVALID_SLUG",
      });

      const malformedUriResp = await getGroupEvents(
        new Request("http://127.0.0.1:3000/api/grupos/%E0%A4%A/events"),
        { params: Promise.resolve({ groupName: "%E0%A4%A" }) },
      );
      expect(malformedUriResp.status).toBe(400);
      expect(await malformedUriResp.json()).toMatchObject({
        status: "error",
        code: "INVALID_SLUG",
      });
    });

    it("devuelve 404 GROUP_NOT_FOUND cuando el grupo no existe", async () => {
      const response = await getGroupEvents(
        new Request("http://127.0.0.1:3000/api/grupos/no-existe-grupo/events"),
        { params: Promise.resolve({ groupName: "no-existe-grupo" }) },
      );

      expect(response.status).toBe(404);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.json()).toMatchObject({
        status: "error",
        code: "GROUP_NOT_FOUND",
      });
    });

    it("abre stream SSE 200 con cabeceras exactas, emite connected, reenvía expense_added y limpia al abortar", async () => {
      const group = await createGroup({
        name: "Viaje SSE",
        description: "Prueba en vivo",
      });

      const abortController = new AbortController();
      const response = await getGroupEvents(
        new Request(`http://127.0.0.1:3000/api/grupos/${group.slug}/events`, {
          signal: abortController.signal,
        }),
        { params: Promise.resolve({ groupName: group.slug }) },
      );

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe(
        "text/event-stream; charset=utf-8",
      );
      expect(response.headers.get("cache-control")).toBe(
        "no-cache, no-transform",
      );
      expect(response.headers.get("connection")).toBe("keep-alive");
      expect(response.headers.get("x-accel-buffering")).toBe("no");
      expect(response.body).not.toBeNull();

      const reader = response.body!.getReader();
      const decoder = new TextDecoder();

      // 1) Directiva retry + evento inicial connected
      const firstChunk = await reader.read();
      expect(firstChunk.done).toBe(false);
      const connectedText = decoder.decode(firstChunk.value);
      expect(connectedText).toContain("retry: 3000\n\n");
      expect(connectedText).toContain("event: connected\n");
      expect(connectedText).toContain(`"groupSlug":"${group.slug}"`);
      expect(getSubscriberCount(group.slug)).toBe(1);

      // 2) Publicación de expense_added recibida en vivo
      publish({
        type: "expense_added",
        groupSlug: group.slug,
        timestamp: "2026-06-01T12:00:00.000Z",
        expense: {
          id: "507f1f77bcf86cd799439099",
          groupId: group.id,
          amountCents: 1999,
          description: "Cena en vivo",
          paidBy: "507f1f77bcf86cd799439011",
          createdAt: "2026-06-01T12:00:00.000Z",
        },
      });

      const secondChunk = await reader.read();
      expect(secondChunk.done).toBe(false);
      const expenseText = decoder.decode(secondChunk.value);
      expect(expenseText).toContain("event: expense_added\n");
      expect(expenseText).toContain("Cena en vivo");
      expect(expenseText).toContain("1999");

      // 3) Abort limpia suscripción inmediatamente y cierra stream
      abortController.abort();
      expect(getSubscriberCount(group.slug)).toBe(0);
      expect(getActiveStreamCount()).toBe(0);

      const finalRead = await reader.read();
      expect(finalRead.done).toBe(true);
    });

    it("cierra de inmediato los streams SSE abiertos al invocar closeAllStreams() y rechaza nuevas conexiones con 503", async () => {
      const group = await createGroup({
        name: "Viaje Apagado",
        description: "Prueba shutdown SSE",
      });

      const response = await getGroupEvents(
        new Request(`http://127.0.0.1:3000/api/grupos/${group.slug}/events`),
        { params: Promise.resolve({ groupName: group.slug }) },
      );

      expect(response.status).toBe(200);
      const reader = response.body!.getReader();
      const firstChunk = await reader.read();
      expect(firstChunk.done).toBe(false);
      expect(getSubscriberCount(group.slug)).toBe(1);
      expect(getActiveStreamCount()).toBe(1);

      // Simular apagado del servidor (SIGINT/SIGTERM -> closeAllStreams)
      closeAllStreams();
      expect(getSubscriberCount(group.slug)).toBe(0);
      expect(getActiveStreamCount()).toBe(0);

      const afterClose = await reader.read();
      expect(afterClose.done).toBe(true);

      // Nuevas solicitudes mientras el servidor está apagándose reciben 503
      const duringShutdown = await getGroupEvents(
        new Request(`http://127.0.0.1:3000/api/grupos/${group.slug}/events`),
        { params: Promise.resolve({ groupName: group.slug }) },
      );
      expect(duringShutdown.status).toBe(503);
      expect(await duringShutdown.json()).toMatchObject({
        status: "error",
        code: "SERVER_SHUTTING_DOWN",
      });
    });
  });
});
