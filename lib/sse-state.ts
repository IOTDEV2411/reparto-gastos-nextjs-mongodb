export type SseConnectionState = "live" | "reconnecting" | "disconnected";

/**
 * Constantes estándar WHATWG de `EventSource.readyState`.
 */
export const SSE_READY_STATE = {
  CONNECTING: 0,
  OPEN: 1,
  CLOSED: 2,
} as const;

/**
 * Tiempo máximo de silencio del servidor antes de asumir que la conexión SSE
 * quedó estancada o cerrada sin disparar `error` (1,5x el heartbeat de 10 s).
 */
export const SSE_HEARTBEAT_TIMEOUT_MS = 15_000;

export interface SseLifecycleSnapshot {
  status: SseConnectionState;
  needsReconcile: boolean;
}

export interface SseConnectedTransition extends SseLifecycleSnapshot {
  shouldRefresh: boolean;
}

/**
 * Resuelve la transición inmediata ante un evento `error` de `EventSource`:
 * - `CONNECTING` (0) -> `reconnecting`
 * - `CLOSED` (2) -> `disconnected`
 * En ambos casos marca `needsReconcile = true` para refrescar al reconectar.
 */
export function resolveSseErrorTransition(
  readyState: number,
): SseLifecycleSnapshot {
  if (readyState === SSE_READY_STATE.CLOSED) {
    return { status: "disconnected", needsReconcile: true };
  }

  if (readyState === SSE_READY_STATE.CONNECTING) {
    return { status: "reconnecting", needsReconcile: true };
  }

  return { status: "reconnecting", needsReconcile: true };
}

/**
 * Resuelve el evento `connected`: pasa a `live` y solicita `router.refresh()`
 * únicamente si venimos de una caída/reconexión (`needsReconcile === true`),
 * nunca en la conexión inicial.
 */
export function resolveSseConnectedTransition(
  needsReconcile: boolean,
): SseConnectedTransition {
  return {
    status: "live",
    needsReconcile: false,
    shouldRefresh: needsReconcile,
  };
}

/**
 * Resuelve el vencimiento del watchdog por falta de heartbeat/eventos.
 */
export function resolveSseHeartbeatTimeoutTransition(): SseLifecycleSnapshot {
  return {
    status: "reconnecting",
    needsReconcile: true,
  };
}
