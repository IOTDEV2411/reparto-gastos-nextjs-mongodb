import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearAllSubscribersForTests,
  closeAllStreams,
  getActiveStreamCount,
  getSubscriberCount,
  isShuttingDown,
  publish,
  registerStreamCloser,
  subscribe,
} from "@/lib/events";
import type { GroupEventPayload } from "@/lib/types";

describe("lib/events", () => {
  afterEach(() => {
    clearAllSubscribersForTests();
  });

  it("aísla eventos por grupo y limpia suscriptores al desuscribirse de forma idempotente", () => {
    const receivedA: GroupEventPayload[] = [];
    const receivedB: GroupEventPayload[] = [];

    const unsubA = subscribe("viaje-roma", (event) => receivedA.push(event));
    const unsubB = subscribe("cena-equipo", (event) => receivedB.push(event));

    expect(getSubscriberCount("viaje-roma")).toBe(1);
    expect(getSubscriberCount("cena-equipo")).toBe(1);

    const payload: GroupEventPayload = {
      type: "member_added",
      groupSlug: "viaje-roma",
      timestamp: "2026-04-01T10:00:00.000Z",
    };
    publish(payload);

    expect(receivedA).toEqual([payload]);
    expect(receivedB).toEqual([]);

    unsubA();
    unsubA(); // idempotente
    expect(getSubscriberCount("viaje-roma")).toBe(0);
    expect(getSubscriberCount("cena-equipo")).toBe(1);

    publish(payload);
    expect(receivedA).toHaveLength(1);

    unsubB();
    expect(getSubscriberCount("cena-equipo")).toBe(0);
  });

  it("soporta >12 suscriptores simultáneos sin disparar MaxListenersExceededWarning", () => {
    const warnings: Error[] = [];
    const onWarning = (warning: Error) => {
      warnings.push(warning);
    };
    process.on("warning", onWarning);

    try {
      const counts = new Array<number>(15).fill(0);
      const unsubscribers = counts.map((_, idx) =>
        subscribe("grupo-multitab", () => {
          counts[idx] += 1;
        }),
      );

      expect(getSubscriberCount("grupo-multitab")).toBe(15);

      publish({
        type: "expense_added",
        groupSlug: "grupo-multitab",
        timestamp: "2026-04-01T10:05:00.000Z",
      });

      expect(counts.every((count) => count === 1)).toBe(true);
      expect(
        warnings.filter((w) => w.name === "MaxListenersExceededWarning"),
      ).toHaveLength(0);

      for (const unsub of unsubscribers) {
        unsub();
      }
      expect(getSubscriberCount("grupo-multitab")).toBe(0);
    } finally {
      process.off("warning", onWarning);
    }
  });

  it("aísla excepciones de un listener individual sin interrumpir la entrega al resto", () => {
    const healthyBefore = vi.fn();
    const faulty = vi.fn(() => {
      throw new Error("fallo de stream cerrado");
    });
    const healthyAfter = vi.fn();

    subscribe("grupo-resiliente", healthyBefore);
    subscribe("grupo-resiliente", faulty);
    subscribe("grupo-resiliente", healthyAfter);

    const payload: GroupEventPayload = {
      type: "expense_deleted",
      groupSlug: "grupo-resiliente",
      timestamp: "2026-04-01T10:10:00.000Z",
      deletedExpenseId: "507f1f77bcf86cd799439011",
    };

    expect(() => publish(payload)).not.toThrow();
    expect(healthyBefore).toHaveBeenCalledWith(payload);
    expect(faulty).toHaveBeenCalledWith(payload);
    expect(healthyAfter).toHaveBeenCalledWith(payload);
  });

  it("rastrea stream closers, los desregistra al limpiar y closeAllStreams() es idempotente y aísla errores", () => {
    const closedA = vi.fn();
    const faultyCloser = vi.fn(() => {
      throw new Error("controller ya cerrado");
    });
    const closedB = vi.fn();
    const closedC = vi.fn();

    const unregisterA = registerStreamCloser(closedA);
    registerStreamCloser(faultyCloser);
    registerStreamCloser(closedB);
    expect(getActiveStreamCount()).toBe(3);
    expect(isShuttingDown()).toBe(false);

    // Desregistro manual idempotente antes del apagado
    unregisterA();
    unregisterA();
    expect(getActiveStreamCount()).toBe(2);

    // Apagado: cierra los 2 restantes aunque uno lance error
    expect(() => closeAllStreams()).not.toThrow();
    expect(isShuttingDown()).toBe(true);
    expect(getActiveStreamCount()).toBe(0);
    expect(closedA).not.toHaveBeenCalled();
    expect(faultyCloser).toHaveBeenCalledTimes(1);
    expect(closedB).toHaveBeenCalledTimes(1);

    // Llamada repetida a closeAllStreams() es idempotente
    closeAllStreams();
    expect(closedB).toHaveBeenCalledTimes(1);

    // Registrar un nuevo closer con apagado ya activo lo cierra al instante
    registerStreamCloser(closedC);
    expect(closedC).toHaveBeenCalledTimes(1);
    expect(getActiveStreamCount()).toBe(0);
  });
});
