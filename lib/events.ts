import type { GroupEventPayload } from "./types";

export type GroupEventListener = (event: GroupEventPayload) => void;
export type StreamCloser = () => void;

type SubscribersMap = Map<string, Set<GroupEventListener>>;

interface EventBusRuntimeState {
  subscribers: SubscribersMap;
  streamClosers: Set<StreamCloser>;
  shuttingDown: boolean;
  shutdownHooksRegistered: boolean;
}

declare global {
  var __repartoGastosEventBusState: EventBusRuntimeState | undefined;
}

function getRuntimeState(): EventBusRuntimeState {
  if (!globalThis.__repartoGastosEventBusState) {
    globalThis.__repartoGastosEventBusState = {
      subscribers: new Map<string, Set<GroupEventListener>>(),
      streamClosers: new Set<StreamCloser>(),
      shuttingDown: false,
      shutdownHooksRegistered: false,
    };
  }
  return globalThis.__repartoGastosEventBusState;
}

/**
 * Registra de forma estrictamente lazy (en tiempo de ejecución, nunca en
 * top-level durante `next build` ni bajo Vitest) los handlers de `SIGINT` y
 * `SIGTERM` para cerrar los streams SSE activos sin invocar `process.exit()`.
 * Así `server.close()` de `next start` puede concluir el apagado limpio.
 */
function ensureShutdownHooksRegistered(): void {
  const state = getRuntimeState();
  if (state.shutdownHooksRegistered) {
    return;
  }

  if (
    typeof process === "undefined" ||
    typeof process.on !== "function" ||
    process.env.NODE_ENV === "test" ||
    process.env.VITEST === "true"
  ) {
    return;
  }

  state.shutdownHooksRegistered = true;

  const handleShutdownSignal = () => {
    closeAllStreams();
  };

  process.on("SIGINT", handleShutdownSignal);
  process.on("SIGTERM", handleShutdownSignal);
}

/**
 * Suscribe un listener al canal SSE en memoria de un grupo concreto.
 * Usa `Map<string, Set<Listener>>` en lugar de `EventEmitter` para soportar
 * múltiples pestañas abiertas sin disparar `MaxListenersExceededWarning`.
 */
export function subscribe(
  groupSlug: string,
  listener: GroupEventListener,
): () => void {
  ensureShutdownHooksRegistered();
  const map = getRuntimeState().subscribers;
  let listeners = map.get(groupSlug);

  if (!listeners) {
    listeners = new Set<GroupEventListener>();
    map.set(groupSlug, listeners);
  }

  listeners.add(listener);

  let active = true;
  return () => {
    if (!active) return;
    active = false;

    const currentSet = map.get(groupSlug);
    if (!currentSet) return;

    currentSet.delete(listener);
    if (currentSet.size === 0) {
      map.delete(groupSlug);
    }
  };
}

/**
 * Publica un evento únicamente a los suscriptores del `event.groupSlug`.
 * Captura excepciones individuales para evitar que un listener defectuoso
 * interrumpa la entrega al resto de pestañas conectadas.
 */
export function publish(event: GroupEventPayload): void {
  const map = getRuntimeState().subscribers;
  const listeners = map.get(event.groupSlug);
  if (!listeners || listeners.size === 0) {
    return;
  }

  for (const listener of [...listeners]) {
    try {
      listener(event);
    } catch {
      // Aislamiento de fallos por suscriptor: continuar entregando al resto.
    }
  }
}

/**
 * Registra el callback de cierre de un stream SSE activo para poder cerrarlo
 * de inmediato durante el apagado del servidor (`SIGINT`/`SIGTERM`).
 */
export function registerStreamCloser(closeFn: StreamCloser): () => void {
  ensureShutdownHooksRegistered();
  const state = getRuntimeState();

  if (state.shuttingDown) {
    try {
      closeFn();
    } catch {
      // Aislamiento de error en cierre inmediato durante apagado.
    }
    return () => {};
  }

  state.streamClosers.add(closeFn);

  let registered = true;
  return () => {
    if (!registered) return;
    registered = false;
    state.streamClosers.delete(closeFn);
  };
}

/**
 * Marca el proceso en estado de apagado y cierra todos los streams SSE activos
 * de forma idempotente, aislando cualquier excepción individual.
 */
export function closeAllStreams(): void {
  const state = getRuntimeState();
  state.shuttingDown = true;

  const closers = [...state.streamClosers];
  state.streamClosers.clear();

  for (const closeFn of closers) {
    try {
      closeFn();
    } catch {
      // Aislamiento de fallos por stream: continuar cerrando el resto.
    }
  }
}

/**
 * Indica si el servidor ya inició el apagado de streams SSE.
 */
export function isShuttingDown(): boolean {
  return getRuntimeState().shuttingDown;
}

/**
 * Devuelve el número de streams SSE activos registrados (diagnóstico/tests).
 */
export function getActiveStreamCount(): number {
  return getRuntimeState().streamClosers.size;
}

/**
 * Devuelve el número de suscriptores activos para un grupo (diagnóstico/tests).
 */
export function getSubscriberCount(groupSlug: string): number {
  return getRuntimeState().subscribers.get(groupSlug)?.size ?? 0;
}

/**
 * Limpia suscriptores, closers y estado de apagado (solo para aislamiento de tests).
 */
export function clearAllSubscribersForTests(): void {
  const state = getRuntimeState();
  state.subscribers.clear();
  state.streamClosers.clear();
  state.shuttingDown = false;
}
