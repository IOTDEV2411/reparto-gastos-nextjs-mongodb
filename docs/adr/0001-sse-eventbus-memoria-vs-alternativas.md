# ADR-0001: Tiempo real con SSE y `EventBus` en memoria frente a Change Streams o Redis

- **Estado**: Aceptada
- **Fecha**: 2026-12-29

## Contexto

Cuando un participante añade un miembro, registra un gasto o elimina un gasto en una pestaña, el resto de pestañas abiertas sobre el mismo grupo deben actualizar balances y liquidación automáticamente sin recargar la página. El tráfico en tiempo real es estrictamente unidireccional (servidor → cliente) y el entorno objetivo del microproyecto corre sobre una instancia local única de Node.js conectada a un servicio MongoDB standalone (`127.0.0.1:27017`, `Server 8.2`) y a `mongodb-memory-server` en pruebas y CI.

Se evaluaron tres alternativas:

1. **Server-Sent Events (SSE) + `EventBus` en memoria sobre `globalThis`**.
2. **MongoDB Change Streams** (`collection.watch()`).
3. **Redis Pub/Sub + SSE o WebSockets**.

## Decisión

Implementar actualizaciones en tiempo real mediante **SSE** en `GET /api/grupos/[groupName]/events` respaldado por un **`EventBus` en memoria anclado en `globalThis`** (`lib/events.ts`), con las siguientes garantías de ingeniería:

1. **Estructura sin `EventEmitter`**: se utiliza `Map<string, Set<GroupEventListener>>` en lugar de `EventEmitter` de Node.js para admitir cualquier número de pestañas abiertas por grupo sin disparar `MaxListenersExceededWarning` (verificado con >12 suscriptores simultáneos) y aislar excepciones individuales por suscriptor.
2. **Protocolo SSE observable por el cliente**:
   - Emite `retry: 3000\n\n` y `event: connected\ndata: {...}\n\n` al abrir la conexión.
   - Emite `event: heartbeat\ndata: {"timestamp":"..."}\n\n` cada `10_000 ms` en lugar de comentarios SSE (`: keep-alive\n\n`). Según la especificación WHATWG de `EventSource`, los comentarios se descartan antes de llegar a JavaScript y dejan al cliente ciego ante cortes silenciosos.
   - Cabeceras explícitas: `Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: no-cache, no-transform`, `Connection: keep-alive` (inocua en HTTP/1.1; gestionada automáticamente en HTTP/2) y `X-Accel-Buffering: no`.
3. **Máquina de estados y watchdog en cliente (`lib/sse-state.ts` + `components/LiveStatusBadge.tsx`)**:
   - El estado `"En vivo"` solo se confirma al recibir un payload validado (`connected`, `heartbeat` o evento de dominio), no meramente en `open`.
   - Ante `error`, cambia inmediatamente a `Reconectando` (`EventSource.CONNECTING`) o `Desconectado` (`EventSource.CLOSED`) y marca reconciliación pendiente.
   - Un watchdog de `15_000 ms` (1,5× el heartbeat) más listeners `window` `offline`/`online` detectan caídas silenciosas y fuerzan reconexión; al volver `connected` tras una caída se ejecuta `router.refresh()` (nunca en la conexión inicial).
4. **Apagado limpio de streams en producción (`next start`)**:
   - Se comprobó en `node_modules/next/dist/server/lib/start-server.js` (líneas 373–384, `next@16.5.3`) que en `next dev` (`isDev === true`) Next.js invoca `server.closeAllConnections()`, mientras que en `next start` (`isDev === false`) solo llama a `server.close()`. Como los streams SSE abiertos mantienen respuestas HTTP activas, `next start` cerraba el socket `LISTENING` pero dejaba el proceso Node vivo con sockets `ESTABLISHED` enviando heartbeats y manteniendo `"En vivo"` en el navegador tras `Ctrl+C`.
   - Se resuelve registrando cada stream activo en `registerStreamCloser(cleanup)` y ejecutando `closeAllStreams()` desde handlers `SIGINT`/`SIGTERM` registrados de forma **estrictamente lazy en runtime** (nunca en top-level durante `next build`, omitidos bajo Vitest y sin llamar a `process.exit()`). Dentro de `cleanup()` se elimina explícitamente `request.signal.removeEventListener("abort", onAbort)` y se rechazan nuevas conexiones durante apagado con `503 SERVER_SHUTTING_DOWN`.

### Alternativas descartadas

- **MongoDB Change Streams**: exige desplegar MongoDB como Replica Set (incluso en desarrollo local y en CI), lo que añade complejidad operativa innecesaria y no funciona por defecto contra un servicio standalone ni `mongodb-memory-server` básico.
- **Redis Pub/Sub / WebSockets**: añade un segundo servicio de infraestructura externa sin aportar valor en una única instancia local, y WebSockets introduce complejidad bidireccional cuando las mutaciones ya viajan por Server Actions.

## Consecuencias

- **Positivas**: cero infraestructura adicional; funciona en `next dev`, `next start` y CI `cloudrun`; sincronización entre pestañas inmediata con reconciliación tras cortes; cierre limpio de producción verificado en `< 100 ms` (`67 ms` EOF en `curl.exe`, `87 ms` salida autónoma de Node sin sockets `LISTENING`/`ESTABLISHED` residuales) y transición a `Reconectando` en ~2 s en navegador tras `Ctrl+C`.
- **Negativas / límites**: el `EventBus` en memoria no propaga eventos entre múltiples réplicas horizontales de Node.js. Si el sistema creciera a despliegue multi-instancia o serverless sin estado persistente, sería necesario sustituir `lib/events.ts` por un adaptador sobre Redis Pub/Sub o MongoDB Change Streams manteniendo intacta la interfaz `subscribe`/`publish`.
