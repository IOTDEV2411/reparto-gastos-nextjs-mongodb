# AGENTS.md — Especificación técnica de `1.3.80-reparto-gastos` (TAREA_07)

Especificación spec-first del microproyecto **Reparto de Gastos — Next.js + MongoDB (estilo Splitwise)** del máster MISEIA (CodeCrypto).

---

## 1. Resumen del enunciado y criterios de evaluación

### Objetivo funcional (`README.md`)
Construir una aplicación web de **gastos compartidos en grupo** sin autenticación (el nombre único del grupo tipo slug actúa como clave de acceso):
- **Crear un grupo** con nombre único (slug) y descripción opcional.
- **Buscar / acceder a un grupo** existente por su nombre.
- **Añadir miembros** al grupo (sin duplicados dentro del mismo grupo).
- **Apuntar gastos**: importe, descripción y miembro que realizó el pago.
- **Panel de liquidación**: calcular y mostrar la lista mínima de transferencias (`from → to`) para saldar las cuentas, con balances claros por miembro.
- **Actualización en vivo (SSE)**: cuando otro miembro añade o elimina un gasto o añade un miembro en otra pestaña, el grupo se actualiza automáticamente sin recargar la página.

### Criterios de `cc:que-se-valora` y rúbrica `microproyecto-software-v1`
- El bloque `<!-- BEGIN cc:que-se-valora --> ... <!-- END cc:que-se-valora -->` de `README.md` **no debe modificarse ni eliminarse**.
- Pesos de la rúbrica: **Funcionalidad 0.35**, **Calidad 0.25**, **Documentación 0.15**, **Vídeo 0.25**.
- El enunciado es la guía principal y no se penaliza omitir elementos no pedidos (por ejemplo, no añadir login).
- Al tratarse de un proyecto con UI completa, cubrir explícitamente todos los estados intermedios (`fn_estados_intermedios_ui`) junto con tests, cobertura reportada, CI en verde, ADRs, benchmarks y vídeo estructurado permite alcanzar `9,65 → 10` aun con el despliegue público aplazado.

---

## 2. Entorno local verificado (Fase 1, solo lectura)

- **Node.js**: `v24.18.0`
- **npm**: `11.16.0`
- **MongoDB**: servicio Windows `MongoDB` (`C:\Program Files\MongoDB\Server\8.2\bin\mongod.exe`, inicio automático) en estado `Running`, respondiendo en `127.0.0.1:27017`. `mongosh` no está disponible en el `PATH`.
- **Git local (`.git/config`)**: `core.filemode=false`, `core.autocrlf=input`, `user.email=simeonvega24@gmail.com`.
  - No modificar `~/.gitconfig`; `safe.directory` ya fue configurado en local por el alumno y `git status -s` funciona directamente.
- **CI del curso (`gitlab.codecrypto.academy`)**:
  - Runner compartido con `tags: [cloudrun]` y ejecutor **shell** (sin Docker: ignora `image:` y `services:`).
  - Scripts con `pipefail`; las pruebas contra MongoDB usan `mongodb-memory-server` con `MONGOMS_DOWNLOAD_DIR` cacheado dentro de `$CI_PROJECT_DIR`.
  - Reporte de cobertura parseable por GitLab (`Lines`) y artifact `cobertura-coverage.xml`.

---

## 3. Stack objetivo

| Capa | Tecnología / Restricción |
|---|---|
| Framework web | Next.js 16 (App Router, `params` como `Promise`, Server Actions con `useActionState`, `revalidatePath`) |
| UI | React 19, Tailwind CSS v4, TypeScript estricto (`strict: true`) |
| Base de datos | MongoDB driver nativo (`MONGODB_URI=mongodb://127.0.0.1:27017`, `MONGODB_DB=reparto_gastos`) |
| Validación | Zod v4 |
| Tiempo real | Server-Sent Events (`/api/grupos/[groupName]/events`) + `EventBus` en memoria sobre `globalThis` |
| Testing y cobertura | Vitest + `@vitest/coverage-v8` + `mongodb-memory-server` |
| Calidad | ESLint configurado y versionado, `package-lock.json` commiteado |

### Versiones exactas instaladas (Fase 2, 0 vulnerabilidades en `npm audit`)

| Paquete | Versión | Tipos (`types`/`typings`) | `engines.node` |
|---|---|---|---|
| `next` | `16.5.3` | `index.d.ts` | `>=20.9.0` |
| `react` | `19.3.1` | `@types/react` (`19.3.4`) | `>=0.10.0` |
| `react-dom` | `19.3.1` | `@types/react-dom` (`19.3.0`) | `(any)` |
| `tailwindcss` | `4.3.3` | n/a | `(any)` |
| `@tailwindcss/turbopack` | `4.3.3` | `./dist/index.d.ts` | `(any)` |
| `typescript` | `5.9.3` | `./lib/typescript.d.ts` | `>=14.17` |
| `mongodb` | `7.10.1` | `mongodb.d.ts` (incluidos; sin `@types/mongodb`) | `>=20.19.0` |
| `zod` | `4.6.7` | `./index.d.cts` | `(any)` |
| `eslint` | `10.17.0` | `./lib/types/index.d.ts` | `^20.19.0 \|\| ^22.13.0 \|\| >=24` |
| `eslint-config-next` | `16.5.3` | n/a | `(any)` |
| `vitest` | `4.1.12` | `./dist/index.d.ts` | `^20.0.0 \|\| ^22.0.0 \|\| >=24.0.0` |
| `@vitest/coverage-v8` | `4.1.12` | `./dist/index.d.ts` | `(any)` |
| `mongodb-memory-server` | `12.1.0` | `index.d.ts` | `>=20.19.0` |
| `@types/node` | `20.19.43` | `index.d.ts` | `(any)` |

> **Compatibilidad con CI `cloudrun`**: se fijó `mongodb@^7.10.1` (`engines.node >=20.19.0`) en lugar de `mongodb@8.0.0` (exige `>=22.24.0`), y `vitest@^4.1.12` + `@vitest/coverage-v8@^4.1.12` (`engines.node ^20 \|\| ^22 \|\| >=24`) en lugar de `vitest@5.1.2` (exige `>=22.12` y entra en conflicto de peer con `@types/node@^20`).

### Notas verificadas en `node_modules/next/dist/docs/` (`next@16.5.3`)

- **Tailwind CSS v4 + Turbopack**: Next.js `16.5.3` integra Tailwind v4 vía `turbopack.rules["*.css"]` con el loader `@tailwindcss/turbopack` en `next.config.ts` (no requiere `postcss.config.mjs`).
- **Interacción de `cacheComponents` (`cacheComponents: false` en `next.config.ts`) con `app/grupos/[groupName]/page.tsx` y `/api/grupos/[groupName]/events`**:
  - Se mantiene `cacheComponents: false` explícitamente (y se omite `partialPrefetching`, que lanza error de configuración si `cacheComponents` no es `true`).
  - Según `cacheComponents.md`, `migrating-to-cache-components.md` y `loading.md`: con `cacheComponents: true` se deshabilita `export const dynamic = 'force-dynamic'`, Next.js envía una shell prerrenderizada con HTTP `200` antes de ejecutar comprobaciones en runtime (haciendo que `notFound()` en `app/grupos/[groupName]/page.tsx` devuelva HTTP `200` soft-404 incluso con `instant = false`) y preserva rutas ocultas con `<Activity mode="hidden">`.
  - Con `cacheComponents: false`, tanto `app/grupos/[groupName]/page.tsx` como `/api/grupos/[groupName]/events/route.ts` y `/api/health/route.ts` pueden declarar `export const dynamic = 'force-dynamic'` y garantizar lecturas frescas de MongoDB sin cacheo accidental. En la verificación real de producción local (Fase 5) se constató literalmente lo documentado en `loading.md`: al existir `app/grupos/[groupName]/loading.tsx`, Next.js inicia el streaming del skeleton con `HTTP/1.1 200 OK` y después transmite la UI de `not-found.tsx` (con `<meta name="robots" content="noindex">`), mientras que `GET /api/grupos/no-existe-123/events` devuelve `HTTP/1.1 404 Not Found` (`GROUP_NOT_FOUND`) y `GET /api/grupos/slug_invalido!/events` devuelve `HTTP/1.1 400 Bad Request` (`INVALID_SLUG`).
  - En `Route Handlers`, `GET` no se cachea por defecto en Next.js 16, `params` es una `Promise` (tipable con `RouteContext<'/api/grupos/[groupName]/events'>` o `{ params: Promise<{ groupName: string }> }`), `mongodb` ya está incluido por defecto en `serverExternalPackages` y el streaming SSE se implementa con Web `ReadableStream` + `new Response(stream, { headers })`.
- **Bloques gestionados por `next dev`**: si `next dev` añade `<!-- BEGIN:nextjs-agent-rules -->` (o `<!-- BEGIN:nextjs-agent-upgrade -->`) a `AGENTS.md`, conservarlo intacto para evitar diffs recurrentes.

---

## 4. Estructura exacta de carpetas

```text
app/
  layout.tsx
  globals.css
  page.tsx                              # Crear o buscar grupo
  grupos/
    [groupName]/
      page.tsx                          # Vista del grupo (Server Component)
      loading.tsx                       # Skeleton de carga
      not-found.tsx                     # Vista 404 limpia para grupos inexistentes
  api/
    grupos/
      [groupName]/
        events/
          route.ts                      # Stream SSE del grupo
    health/
      route.ts                          # Healthcheck con ping real a MongoDB
components/                             # En la raíz del repositorio (no bajo app/ ni src/)
  CreateGroupForm.tsx
  FindGroupForm.tsx
  AddMemberForm.tsx
  MembersList.tsx
  AddExpenseForm.tsx
  ExpensesList.tsx
  SettlementPanel.tsx
  CopyGroupLinkButton.tsx
  LiveStatusBadge.tsx
lib/
  settlement.ts                         # Algoritmo puro y determinista de reparto de deudas
  mongodb.ts                            # Cliente singleton en globalThis
  types.ts                              # Tipos de dominio, documentos MongoDB y DTOs serializables
  validation.ts                         # Esquemas Zod v4 y normalización de slug/nombre
  env.ts                                # Lectura y validación de variables de entorno
  events.ts                             # EventBus en memoria sobre globalThis + closers lazy SIGINT/SIGTERM
  sse-state.ts                          # Máquina de transiciones pura para LiveStatusBadge
  format.ts                             # Formateo monetario EUR (€) con Intl.NumberFormat('es-ES')
  db/
    common.ts                           # Constantes de colecciones, parseObjectId y mappers a DTO
    indexes.ts                          # Creación idempotente de índices únicos (WeakMap<Db>)
    groups.ts                           # Queries de grupos y snapshot serializable
    members.ts                          # Queries de miembros
    expenses.ts                         # Queries de gastos con validación de pertenencia
  actions/
    types.ts                            # Tipos ActionState serializables para useActionState
    groups.ts                           # Server Actions de grupos (redirect fuera de try/catch)
    members.ts                          # Server Actions de miembros + emisión SSE
    expenses.ts                         # Server Actions de gastos (crear/eliminar) + emisión SSE
tests/                                  # Tests unitarios y de integración (mongodb-memory-server)
scripts/                                # Scripts auxiliares (benchmarks, smoke test / CI si aplica)
docs/                                   # ÚNICAMENTE el trío documental del repositorio
  adr/                                  # ADRs numerados (Contexto / Decisión / Consecuencias)
  uso-de-ia.md                          # Prompts, borrador → cambio → motivo, verificación
  benchmarks.md                         # Método, tabla repetida, conclusión y límites
```

### Materiales del vídeo (OBLIGATORIAMENTE fuera del repositorio)
Siguiendo `..\..\CLAUDE.md`, los ficheros de preparación del vídeo se guardan en la carpeta padre `D:\COURSES\CODECRYPTO\MISEIA\TAREAS\TAREA_07\` y **nunca** dentro del repo ni enlazados desde `README.md`:
- `..\GUION-VIDEO.md` (escaleta base diseñada para **6:15–6:45**, previendo el +25 % de margen operativo para cerrar la grabación en **6:45–7:00**, siempre < 7:30).
- `..\diapositivas-cierre.html` (cierre reflexivo explícito: qué logré, qué aprendí, qué mejoraría y próximos pasos).

---

## 5. Reglas técnicas críticas obligatorias

1. **`redirect()` siempre FUERA de `try/catch` en Server Actions**:
   - En Next.js App Router, `redirect()` lanza un error interno (`NEXT_REDIRECT`). Cualquier llamada a `redirect()` debe ir fuera de bloques `try/catch` (o relanzar explícitamente con `unstable_rethrow` / comprobación previa), nunca silenciada en un `catch`.
2. **DTOs estrictamente serializables entre Server y Client (`'use client'`)**:
   - Prohibido pasar instancias de `ObjectId`, `Date` o `Map` desde Server Components o Server Actions a componentes cliente.
   - Todo DTO de salida usa identificadores `string` (`id`, `groupId`, `paidBy`) y timestamps en formato ISO-8601 `string` (`createdAt`).
3. **Dinero en céntimos enteros y determinismo en `lib/settlement.ts`**:
   - Todos los importes se almacenan y operan como enteros `amountCents` (nunca `float` para persistencia ni cálculos).
   - Moneda fija `EUR (€)` con `Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })`.
   - Al dividir un gasto `amountCents` equitativamente entre `N` miembros, ordenar los miembros de forma determinista (`createdAt ASC, id ASC`) y asignar `+1` céntimo a los primeros `amountCents % N` miembros.
   - Invariante obligatorio: `sum(balances) === 0` (la suma de los balances netos de todos los miembros es siempre exactamente `0`).
   - Desempate determinista en el emparejamiento greedy `O(N log N)` entre acreedores y deudores (`netCents` en valor absoluto descendente y, ante empate, `createdAt ASC, id ASC`). Este algoritmo garantiza como máximo `N - 1` transferencias y es óptimo en la mayoría de casos prácticos, aunque encontrar el mínimo global absoluto cuando existen subconjuntos disjuntos de suma cero es un problema NP-completo (este trade-off se documentará en un ADR dedicado en `docs/adr/`).
4. **Integridad de datos e índices en MongoDB**:
   - Slug normalizado con patrón estricto `^[a-z0-9]+(?:-[a-z0-9]+)*$` (minúsculas, sin acentos, separadores colapsados a `-`).
   - Índice único en `groups.slug` (el nombre/slug del grupo es único).
   - Índice único compuesto `{ groupId: 1, normalizedName: 1 }` en `members` (evita duplicados insensibles a mayúsculas o espacios sobrantes dentro del mismo grupo).
   - Validación estricta de pertenencia: antes de insertar un gasto, comprobar que `paidBy` pertenece al mismo `groupId`; al eliminar un gasto, comprobar también que pertenezca a ese `groupId`.
5. **SSE en `/api/grupos/[groupName]/events`**:
   - Basado en `EventBus` en memoria sobre `globalThis` (sin Change Streams porque requieren Replica Set).
   - Validar existencia del grupo antes de abrir el stream (`404` JSON consistente si no existe).
   - Emitir evento inicial `connected` al conectar y heartbeat periódico (~20 s) para mantener viva la conexión.
   - Limpiar listener e intervalo de heartbeat en `request.signal` (`abort`) y ante cierres de stream.
   - Cabeceras obligatorias:
     - `Content-Type: text/event-stream; charset=utf-8`
     - `Cache-Control: no-cache, no-transform`
     - `Connection: keep-alive` (cabecera HTTP/1.1 inocua; en HTTP/2 el transporte la ignora/gestiona automáticamente)
     - `X-Accel-Buffering: no`
6. **UI 100 % en español y estados intermedios explícitos**:
   - Interfaz, validaciones, mensajes de error y textos accesibles completamente en español.
   - Sin login ni flujos de autenticación (respetando el enunciado).
   - Prohibido usar `alert()`, `confirm()` o `prompt()` nativos del navegador (confirmación inline para acciones como eliminar un gasto).
   - Estados intermedios cubiertos explícitamente:
     - `loading`: `loading.tsx` con skeletons y estados `isPending` en formularios (`useActionState`).
     - `empty`: mensajes y guía clara cuando un grupo aún no tiene miembros o gastos.
     - `all settled`: estado explícito cuando el grupo tiene gastos pero todas las cuentas quedan saldadas (`0` transferencias pendientes).
     - `404 grupo`: `app/grupos/[groupName]/not-found.tsx` limpia con enlaces para buscar otro grupo o crear uno nuevo.
     - Errores inline por campo y a nivel de formulario/acción.
     - Badge de estado SSE visible: `En vivo`, `Reconectando`, `Desconectado`.
7. **Convenciones de repositorio y seguridad**:
   - Todos los ficheros nuevos en **UTF-8 sin BOM** y saltos de línea **LF**.
   - Sin secretos en el repositorio: `.env.example` commiteado sin credenciales reales; `.env*` (salvo `.env.example`) en `.gitignore`.
   - No modificar `..\..\CLAUDE.md` ni el bloque `cc:que-se-valora` de `README.md`.
   - No ejecutar `git commit` ni `git push` sin autorización expresa del alumno.
   - Si se arrancan servidores locales (`next dev` / `next start`), verificar puertos con `netstat -ano` y finalizar el árbol de procesos con `taskkill` al terminar.

---

## 6. Decisiones arquitectónicas (APROBADAS)

Todas las decisiones siguientes han sido revisadas y **APROBADAS** por el alumno para iniciar la Fase 2:

1. **Tiempo real por SSE con `EventBus` en memoria sobre `globalThis` — [APROBADA]**
   - Implementación mediante `EventBus` sobre `globalThis` + evento inicial `connected` + heartbeat ~20 s + limpieza en `request.signal`.
   - Trade-off frente a MongoDB Change Streams (requiere Replica Set) y Redis Pub/Sub (servicio adicional innecesario para instancia única local) documentado en ADR (`docs/adr/`).
2. **Extras pertinentes del dominio — [APROBADA]**
   - Panel de balances por miembro (total pagado, cuota asignada y balance neto).
   - Eliminación de gasto con confirmación inline (sin `confirm()`) y emisión SSE en vivo.
   - Botón para copiar enlace del grupo al portapapeles con feedback visual.
   - Endpoint `GET /api/health` con ping real a MongoDB (`200` / `503` JSON consistente).
   - Vista `not-found` limpia para grupos inexistentes (`404`).
3. **Despliegue público aplazado + despliegue local verificable — [APROBADA]**
   - El despliegue público queda aplazado explícitamente (se indicará con transparencia en `README.md`).
   - Se documenta y verifica un despliegue local reproducible de producción (`npm run build` + `npx next start -H 127.0.0.1 -p 3000` + verificación con `curl.exe`) y todos los estados intermedios de la UI.
4. **Moneda, idioma y modelo de asistencia — [APROBADA]**
   - Moneda fija `EUR (€)` formateada con `Intl.NumberFormat('es-ES')` y almacenamiento en céntimos enteros `amountCents`.
   - UI íntegramente en español.
   - Modelo de IA utilizado y documentado: `Gemini Neon XHigh (gemini-4-neon-xhigh)`.

---

## 7. Plan de ejecución en 6 fases

- **Fase 1 (completada) — Inspección y especificación**:
  - Inspección local de solo lectura, confirmación de `..\..\CLAUDE.md` y creación de `AGENTS.md` con decisiones aprobadas.
- **Fase 2 (completada) — Bootstrap y tooling**:
  - Inicialización de proyecto con Next.js `16.5.3`, React `19.3.1`, Tailwind CSS `4.3.3` (`@tailwindcss/turbopack`), TypeScript `5.9.3` estricto, ESLint `10.17.0`, Zod `4.6.7`, MongoDB driver nativo `7.10.1`, Vitest `4.1.12` + `@vitest/coverage-v8` + `mongodb-memory-server` `12.1.0`.
  - Lectura de `node_modules/next/dist/docs/` antes de fijar `next.config.ts` (`cacheComponents: false`).
  - Creación de `.gitattributes`, `.gitignore`, `.env.example`, `tsconfig.json`, `eslint.config.mjs`, `vitest.config.mts`, cascarón mínimo en `app/` y scripts de `package.json` (`dev`, `build`, `start`, `lint`, `typecheck`, `test`, `test:coverage`).
- **Fase 3 (completada) — Dominio puro, validación y capa de datos**:
  - Implementación de `lib/types.ts`, `lib/env.ts`, `lib/validation.ts`, `lib/format.ts`, `lib/settlement.ts`, `lib/mongodb.ts`, `lib/events.ts` y `lib/db/*` (`common.ts`, `indexes.ts`, `groups.ts`, `members.ts`, `expenses.ts`).
  - Tests unitarios (`env`, `validation`, `format`, `settlement` con 60 escenarios deterministas de semilla fija, `events`) y de integración contra `mongodb-memory-server` (`tests/integration/db.test.ts`).
- **Fase 4 (completada) — Server Actions, rutas API y UI completa**:
  - Implementación de `lib/actions/*` (`types.ts`, `groups.ts`, `members.ts`, `expenses.ts`, con `redirect()` siempre fuera de `try/catch`), `GET /api/health` y `GET /api/grupos/[groupName]/events` (SSE con `connected`, heartbeat ~20 s y limpieza en `request.signal`/`cancel`).
  - Implementación completa de `app/*` (`layout.tsx`, `globals.css`, `page.tsx`, `grupos/[groupName]/page.tsx`, `loading.tsx`, `not-found.tsx`) y `components/*` en español con todos los estados intermedios, confirmación inline sin `alert()`/`confirm()` y sincronización SSE en tiempo real.
  - Tests de integración de rutas API (`tests/integration/routes.test.ts`) y Server Actions (`tests/integration/actions.test.ts`).
- **Fase 5 (completada) — Verificación integral, CI y correcciones post-pruebas**:
  - Auditoría estática de invariantes (`redirect()` fuera de `try/catch`, `0` diálogos nativos, `0` usos de `EventEmitter`, validación estricta `INVALID_SLUG` en SSE y ceros a la izquierda en `parseEuroToCents`).
  - Configuración de `.gitlab-ci.yml` (`tags: [cloudrun]`, shell runner, caché de `.npm/` y `.cache/mongodb-binaries/`, lint + typecheck + test:coverage + build + cobertura XML).
  - Prueba de mutación manual sobre `lib/settlement.ts` (3/5 tests fallaron al omitir el resto `+1`, 5/5 tras revertir).
  - Benchmark reproducible (`scripts/benchmark-settlement.mjs`) ejecutado en 2 pasadas completas para `N = 10, 50, 200`.
  - Verificación real de producción local (`npm run build` + `next start -H 127.0.0.1 -p 3000`) + 2 rondas de mejoras post-pruebas manuales: formularios controlados en React 19 (sin reseteo en error), `retry: 3000` + `event: heartbeat` (`10 s`) + `lib/sse-state.ts` + watchdog (`15 s`) y cierre limpio de streams SSE en `SIGINT`/`SIGTERM` (`67 ms` EOF / `87 ms` salida autónoma de Node; `42/42` tests, `89.67 %` cobertura de líneas).
- **Fase 6 (completada, pendiente de commit/push y primer pipeline en `cloudrun`) — Cierre documental y preparación del vídeo**:
  - Actualización de `README.md` (conservando byte a byte el bloque `cc:que-se-valora`, añadiendo badges, diagrama Mermaid con flujos de error, carga explícita de variables antes de `npm run start`, cobertura `89.67 %`, comandos `curl.exe` verificados y constancia de despliegue público aplazado).
  - Redacción del trío documental en `docs/`: 4 ADRs en `docs/adr/`, `docs/uso-de-ia.md` y `docs/benchmarks.md` (2 pasadas literales).
  - Generación fuera del repo de `..\GUION-VIDEO.md` (`6:15–6:45`, checklist con variables de entorno previas a `npm run start`) y `..\diapositivas-cierre.html` (autocontenida, 1080p, 4 frases de cierre literales).
