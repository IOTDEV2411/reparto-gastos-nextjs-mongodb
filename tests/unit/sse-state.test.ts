import { describe, expect, it } from "vitest";
import {
  SSE_HEARTBEAT_TIMEOUT_MS,
  SSE_READY_STATE,
  resolveSseConnectedTransition,
  resolveSseErrorTransition,
  resolveSseHeartbeatTimeoutTransition,
} from "@/lib/sse-state";

describe("lib/sse-state", () => {
  it("cambia inmediatamente a reconnecting en CONNECTING y a disconnected en CLOSED al dispararse error", () => {
    expect(resolveSseErrorTransition(SSE_READY_STATE.CONNECTING)).toEqual({
      status: "reconnecting",
      needsReconcile: true,
    });

    expect(resolveSseErrorTransition(SSE_READY_STATE.CLOSED)).toEqual({
      status: "disconnected",
      needsReconcile: true,
    });

    expect(resolveSseErrorTransition(SSE_READY_STATE.OPEN)).toEqual({
      status: "reconnecting",
      needsReconcile: true,
    });
  });

  it("en connected solo solicita router.refresh() tras una reconexión, no en la conexión inicial", () => {
    expect(resolveSseConnectedTransition(false)).toEqual({
      status: "live",
      needsReconcile: false,
      shouldRefresh: false,
    });

    expect(resolveSseConnectedTransition(true)).toEqual({
      status: "live",
      needsReconcile: false,
      shouldRefresh: true,
    });
  });

  it("marca reconnecting y reconciliación pendiente al vencer el watchdog por silencio del servidor", () => {
    expect(SSE_HEARTBEAT_TIMEOUT_MS).toBeGreaterThan(10_000);
    expect(SSE_HEARTBEAT_TIMEOUT_MS).toBeLessThanOrEqual(20_000);
    expect(resolveSseHeartbeatTimeoutTransition()).toEqual({
      status: "reconnecting",
      needsReconcile: true,
    });
  });
});
