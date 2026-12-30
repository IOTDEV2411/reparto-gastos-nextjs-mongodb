# Uso de IA y revisión crítica

Registro transparente de cómo se empleó la asistencia de IA durante el desarrollo de `1.3.80-reparto-gastos` (`TAREA_07`), documentando las correcciones aplicadas sobre los borradores iniciales y la verificación empírica ejecutada en cada fase.

---

## 1. Modelo y metodología de trabajo

- **Herramienta y modelo**: **Antigravity CLI** con **`Gemini Neon XHigh (gemini-4-neon-xhigh)`**.
- **Metodología**: flujo **spec-first en 6 fases** supervisado manualmente paso a paso (el asistente propone cada plan antes de escribir ficheros o ejecutar comandos; el alumno valida cada fase y aporta pruebas manuales reales en navegador):
  1. **Fase 1**: inspección local de solo lectura, contraste con `CLAUDE.md` y especificación en [`AGENTS.md`](../AGENTS.md).
  2. **Fase 2**: scaffolding seguro de Next.js 16 en `%TEMP%`, auditoría de dependencias/engines y lectura obligatoria de `node_modules/next/dist/docs/`.
  3. **Fase 3**: dominio puro en céntimos, validación Zod v4, MongoDB + índices únicos, `EventBus` y tests unitarios/integración.
  4. **Fase 4**: Server Actions, Route Handlers (`/api/health` y SSE), UI completa en español y tests de rutas y acciones.
  5. **Fase 5 + 2 rondas de mejoras post-pruebas manuales**: CI `.gitlab-ci.yml`, prueba de mutación manual, benchmark en 2 pasadas, smoke test `next start`, corrección del auto-reset de formularios en React 19 y corrección del apagado limpio de streams SSE en producción.
  6. **Fase 6**: cierre documental (`README.md`, `docs/adr/`, `docs/benchmarks.md`, `docs/uso-de-ia.md`) y preparación de materiales de vídeo fuera del repositorio.

---

## 2. Borrador / hallazgo → Cambio aplicado → Motivo

| # | Borrador inicial o hallazgo detectado | Cambio aplicado | Motivo técnico / evidencia |
|---|---|---|---|
| 1 | `npm install` resolvió `mongodb@8.0.0` y `vitest@5.1.2` por defecto. | Fijación de `mongodb@^7.10.1` y `vitest@^4.1.12` + `@vitest/coverage-v8@^4.1.12` (`package.json` y `package-lock.json`). | `mongodb@8.0.0` exige `engines.node >=22.24.0` y `vitest@5.1.2` exige `>=22.12.0` además de fallar `ERESOLVE` frente a `@types/node@^20` de Next.js 16. Las versiones fijadas soportan Node `20.19+`, `22` y `24` (compatibles con runner CI `cloudrun`) con `0` vulnerabilidades. |
| 2 | `parseEuroToCents` usaba literales `BigInt` (`100n`, `0n`) para prevenir desbordamiento. | Sustitución por validación estricta de longitud entera (`normalizedInt.length <= 7`, tope `1.000.000,00 €`) con enteros seguros `Number`. | `npm run typecheck` detectó `TS2737` porque `tsconfig.json` de Next.js 16 usa `"target": "ES2017"`. Se preservó aritmética 100 % entera segura sin cambiar el target de compilación. |
| 3 | Se asumió inicialmente que `app/grupos/[groupName]/page.tsx` devolvería HTTP `404` directo al llamar a `notFound()`. | Verificación en `node_modules/next/dist/docs/.../loading.md` y comprobación real con `curl.exe -sS -D - -o NUL /grupos/no-existe-123` + documentación honesta en `AGENTS.md`, `README.md` y ADR-0004. | Al existir `loading.tsx`, Next.js inicia streaming del skeleton con `HTTP/1.1 200 OK` y después transmite `not-found.tsx` con `<meta name="robots" content="noindex">`. El `404` HTTP estricto queda garantizado en `GET /api/grupos/[groupName]/events`. |
| 4 | Uso típico de `EventEmitter` para canales Pub/Sub en memoria. | Implementación de `lib/events.ts` con `Map<string, Set<Listener>>` sobre `globalThis`. | Evita `MaxListenersExceededWarning` al superar 10 pestañas por grupo (verificado en test con 15 suscriptores) y permite aislar excepciones individuales por listener. |
| 5 | `GET /api/grupos/[groupName]/events` validaba `groupName` con `groupSlugSchema` (que normalizaba caracteres inválidos). | Creación de `strictGroupSlugSchema` en `lib/validation.ts` y uso estricto en el Route Handler SSE. | Con el esquema normalizador, `/api/grupos/slug_invalido!/events` se transformaba en `slug-invalido` y devolvía `404` en lugar de `400 INVALID_SLUG`. Verificado tras el cambio en `routes.test.ts` y con `curl.exe` en producción local. |
| 6 | Inputs no controlados en formularios con `useActionState` y reset vía `formRef.current.reset()`. | Conversión a inputs controlados (`useState`) en `AddMemberForm`, `AddExpenseForm`, `CreateGroupForm` y `FindGroupForm`, reseteando solo cuando `result.ok === true` en el wrapper de `useActionState`. | **Hallazgo en prueba manual del alumno**: React 19 ejecuta `form.reset()` automáticamente al terminar cualquier `<form action={...}>`, borrando `"Antonio   Vega"` (miembro duplicado), `"Vino"` (importe `0`/`10.123456`) y reiniciando `Pagado por` al primer miembro. El wrapper evita además `react-hooks/set-state-in-effect`. |
| 7 | Tras pulsar `Ctrl+C` en `npm run start`, la pestaña del navegador mantuvo `● En vivo` durante ~42–55 s. | **Corrección en dos capas**: (a) servidor emite `retry: 3000` y `event: heartbeat` cada `10 s` + cliente añade `lib/sse-state.ts`, watchdog `15 s`, `offline`/`online` y confirmación de `"En vivo"` solo tras payload; (b) `lib/events.ts` registra `registerStreamCloser`/`closeAllStreams` y listeners lazy `SIGINT`/`SIGTERM` (sin `process.exit()`), limpiando `request.signal.removeEventListener('abort', onAbort)` y devolviendo `503` durante apagado. | **Doble causa raíz confirmada en pruebas manuales y `netstat`**: (a) los comentarios SSE (`: keep-alive`) son descartados por el navegador según WHATWG y no avisan a JS; (b) en `next@16.5.3` `start-server.js:373-384`, `next start` llama a `server.close()` sin `closeAllConnections()`, dejando vivo el proceso Node con 2 sockets SSE `ESTABLISHED` enviando heartbeats. Tras el parche, `next start` cierra SSE en `67 ms`, sale solo en `87 ms` y Chrome pasa a `Reconectando` en ~2 s. |
| 8 | Riesgo clásico de envolver `redirect()` dentro de `try/catch` en Server Actions. | Estructuración explícita de `createGroupAction` y `findGroupAction` con `redirect()` fuera de todo `try/catch` + auditoría estática y test de propagación `NEXT_REDIRECT`. | Evita capturar el error de control `NEXT_REDIRECT` como fallo genérico de base de datos. |
| 9 | El borrador del prompt de Fase 1 mencionaba `docs/guion-video.md` dentro del repositorio. | Rechazado tras contrastar con `CLAUDE.md`: dentro del repo solo vive el trío `docs/adr/`, `docs/uso-de-ia.md` y `docs/benchmarks.md`; `GUION-VIDEO.md` y `diapositivas-cierre.html` se generan fuera del repositorio. | Cumple la regla estricta del máster de no commitear ni enlazar materiales del vídeo desde `README.md`. |

---

## 3. Verificación objetiva ejecutada

- **Calidad estática**: `npm run lint` (`exit 0`, 0 warnings) y `npm run typecheck` (`next typegen && tsc --noEmit`, `exit 0`).
- **Tests y cobertura (`npm run test:coverage`)**: **`9/9` archivos de test, `42/42` tests en verde** (unitarios de dominio/SSE + integración contra `mongodb-memory-server` sobre BD, Server Actions y Route Handlers):
  - **Líneas**: **`89.67 %`** (`504/562`) — dominio `lib/`: **`93.53 %`**, `lib/settlement.ts`: **`97.93 %`**, `lib/sse-state.ts`: **`100 %`**, `/api/health`: **`100 %`**.
  - **Sentencias**: `89.33 %` (`511/572`) · **Ramas**: `80.07 %` (`213/266`) · **Funciones**: `92.22 %` (`83/90`).
- **Prueba de mutación manual sobre `lib/settlement.ts`**: al omitir temporalmente el reparto del resto `+1` (`amountCents % N`), **`3/5` tests fallaron inmediatamente** (`MUTATION_EXIT=1`) capturando la rotura del invariante `sum(balances) === 0` (`1`, `2` y `98` céntimos perdidos). Al revertir, `5/5` volvieron a verde (`REVERT_EXIT=0`).
- **Smoke test en producción local (`npm run build` + `next start -H 127.0.0.1 -p 3000`)**:
  - Verificados con `curl.exe` los códigos reales de `/api/health` (`200`), `/api/grupos/slug_invalido!/events` (`400 INVALID_SLUG`), `/api/grupos/no-existe-123/events` (`404 GROUP_NOT_FOUND`), `/grupos/no-existe-123` (`200` streaming + `noindex`) y stream SSE (`200`, `retry: 3000`, `event: connected`).
  - Verificado apagado limpio ante `SIGINT` con stream SSE `ESTABLISHED`: cierre SSE en `67 ms`, fin autónomo de `node.exe` en `87 ms`, cero sockets `LISTENING`/`ESTABLISHED` en `netstat -ano | findstr :3000` y confirmación manual del alumno en Chrome (~2 s a `Reconectando` tras `Ctrl+C` y vuelta automática a `En vivo` al reiniciar).
