# 💸 Reparto de Gastos — Next.js 16 + MongoDB (estilo Splitwise)

[![Pipeline status](https://gitlab.codecrypto.academy/simeonvega24/1.3.80-reparto-gastos/badges/main/pipeline.svg)](https://gitlab.codecrypto.academy/simeonvega24/1.3.80-reparto-gastos/-/pipelines)
[![Coverage report](https://gitlab.codecrypto.academy/simeonvega24/1.3.80-reparto-gastos/badges/main/coverage.svg)](https://gitlab.codecrypto.academy/simeonvega24/1.3.80-reparto-gastos/-/pipelines)

Aplicación web colaborativa de **gastos compartidos en grupo** sin registro ni contraseñas (el nombre único normalizado del grupo tipo *slug* actúa como clave de acceso). Trabaja íntegramente en **céntimos enteros (`EUR €`)**, calcula de forma determinista la lista mínima de transferencias (`from → to`) y sincroniza en vivo todas las pestañas abiertas mediante **Server-Sent Events (SSE)**.

> **Nota sobre despliegue público**: **El despliegue público queda aplazado intencionadamente en esta entrega.** Se documenta más abajo el despliegue local reproducible de producción (`npm run build` + `npm run start`) verificado de extremo a extremo.

---

## 🎯 Funcionalidades implementadas

- **Crear y buscar grupos sin login**: normalización automática a *slug* único (`viaje-a-roma-2026`), previsualización en vivo del enlace y redirección canónica.
- **Gestión de miembros sin duplicados**: índice único compuesto `{ groupId, normalizedName }` insensible a mayúsculas y espacios repetidos.
- **Registro y eliminación de gastos**: importes estrictamente en céntimos enteros (`EUR`), validación de que el pagador pertenece al grupo y eliminación con **confirmación inline** (cero `alert()`/`confirm()`).
- **Panel de liquidación y balances**: tabla por miembro (`Pagado`, `Cuota`, `Balance neto`), reparto determinista del resto (`10,00 € / 3 → 3,34 € / 3,33 € / 3,33 €`), invariante `sum(balances) === 0` y emparejamiento greedy `O(N log N)`.
- **Actualización en vivo (SSE)**: al añadir un miembro o crear/eliminar un gasto en otra pestaña, los balances y transferencias se actualizan sin recargar. Incluye badge de estado (`En vivo`, `Reconectando`, `Desconectado`), heartbeat observable cada `10 s`, watchdog de `15 s` y apagado limpio en `SIGINT`/`SIGTERM`.
- **Extras del dominio y estados intermedios UI**: botón para copiar enlace del grupo, endpoint `GET /api/health` con ping real a MongoDB, skeletons (`loading.tsx`), estados `isPending`, estados vacíos, estado explícito `¡Todas las cuentas están saldadas!`, errores inline conservando el texto introducido en React 19 y página `not-found.tsx` en español.

---

## 🏗️ Arquitectura

```mermaid
flowchart LR
  UI["Navegador / Componentes Cliente\n(useActionState + LiveStatusBadge)"]
  SA["Server Actions\n(lib/actions/*)"]
  DBLayer["Capa de Datos + Validación\n(lib/db/* + lib/validation.ts)"]
  Domain["Dominio Puro\n(lib/settlement.ts)"]
  Mongo[("MongoDB\ngroups / members / expenses")]
  Bus["EventBus en memoria\n(lib/events.ts sobre globalThis)"]
  SSE["Route Handler SSE\nGET /api/grupos/[groupName]/events"]
  Health["Route Handler Health\nGET /api/health"]
  Err["Respuestas de Error\n400 INVALID_SLUG | 404 GROUP_NOT_FOUND\n409 Duplicado | 422 MEMBER_NOT_IN_GROUP\n503 DB_UNAVAILABLE / SHUTTING_DOWN"]

  UI -- "Mutaciones (FormData)" --> SA
  SA -- "Zod v4 + DTOs planos" --> DBLayer
  DBLayer -- "Índices únicos + CRUD" --> Mongo
  DBLayer -- "Snapshot serializable" --> Domain
  SA -- "publish(evento) + revalidatePath" --> Bus
  Bus -- "push en vivo + closeAllStreams" --> SSE
  SSE -- "retry:3000 + connected + heartbeat + eventos" --> UI
  UI -- "Ping diagnóstico" --> Health
  Health -- "command ping:1" --> Mongo
  SA -. "Errores inline / DomainError" .-> Err
  SSE -. "400 / 404 / 503 JSON" .-> Err
  Health -. "503 DB_UNAVAILABLE" .-> Err
```

### Stack y versiones verificadas (`0` vulnerabilidades en `npm audit`)

| Capa | Tecnología | Versión exacta |
|---|---|---|
| Framework web | Next.js (App Router, Turbopack, Server Actions) | `16.5.3` |
| UI y estilos | React / React DOM + Tailwind CSS (`@tailwindcss/turbopack`) | `19.3.1` / `4.3.3` |
| Lenguaje | TypeScript (`strict: true`) | `5.9.3` |
| Base de datos | MongoDB driver nativo (tipos propios `mongodb.d.ts`) | `7.10.1` |
| Validación | Zod v4 | `4.6.7` |
| Testing y cobertura | Vitest + `@vitest/coverage-v8` + `mongodb-memory-server` | `4.1.12` / `12.1.0` |
| Calidad | ESLint + `eslint-config-next` | `10.17.0` / `16.5.3` |

### Estructura de carpetas

```text
app/
  layout.tsx                            # Shell principal (lang="es", sin red externa en build)
  globals.css                           # Tailwind CSS v4
  page.tsx                              # Portada: crear o buscar grupo
  grupos/[groupName]/
    page.tsx                            # Vista del grupo (Server Component dinámico)
    loading.tsx                         # Skeletons de carga
    not-found.tsx                       # Vista 404 limpia en español
  api/
    health/route.ts                     # GET /api/health (ping real a MongoDB)
    grupos/[groupName]/events/route.ts  # Stream SSE del grupo + apagado limpio
components/                             # En la raíz del repositorio
  CreateGroupForm.tsx                   # Preview del slug en vivo, inputs controlados
  FindGroupForm.tsx                     # Acceso por slug con error inline
  AddMemberForm.tsx                     # Alta controlada de miembros
  MembersList.tsx                       # Lista + estado vacío
  AddExpenseForm.tsx                    # Alta controlada en EUR + selector pagador
  ExpensesList.tsx                      # Historial + confirmación inline sin confirm()
  SettlementPanel.tsx                   # Balances, transferencias mínimas y estado saldado
  CopyGroupLinkButton.tsx               # Copiado al portapapeles con feedback visual
  LiveStatusBadge.tsx                   # EventSource + watchdog 15 s + reconexión
lib/
  settlement.ts                         # Algoritmo puro O(N log N) en céntimos enteros
  validation.ts                         # Zod v4, normalizeGroupSlug, parseEuroToCents
  format.ts                             # Formateo EUR (es-ES) y fechas Europe/Madrid
  types.ts                              # Documentos MongoDB, DTOs planos y DomainError
  env.ts                                # Validación lazy de variables de entorno
  mongodb.ts                            # Singleton globalThis (serverSelectionTimeoutMS=5000)
  events.ts                             # EventBus Map<Set> + closers lazy SIGINT/SIGTERM
  sse-state.ts                          # Máquina de transiciones pura para LiveStatusBadge
  db/                                   # common.ts, indexes.ts, groups.ts, members.ts, expenses.ts
  actions/                              # types.ts, groups.ts, members.ts, expenses.ts
tests/                                  # Unitarios (lib/) e integración (mongodb-memory-server)
scripts/                                # benchmark-settlement.mjs
docs/                                   # adr/, uso-de-ia.md, benchmarks.md
```

---

## ⚙️ Instalación y variables de entorno

### Requisitos previos

- **Node.js** `>= 20.19.0` (desarrollado y verificado con `v24.18.0` y `npm 11.16.0`).
- **MongoDB** escuchando en `127.0.0.1:27017` (p. ej. servicio local de MongoDB Community Server).

### 1. Instalar dependencias

```bash
npm install
```

### 2. Variables de entorno (`.env.example`)

El repositorio incluye [`.env.example`](.env.example) sin credenciales reales (`.env*` salvo `.env.example` está ignorado en `.gitignore`):

```env
MONGODB_URI=mongodb://127.0.0.1:27017
MONGODB_DB=reparto_gastos
APP_URL=http://127.0.0.1:3000
```

---

## 🚀 Despliegue local verificable (producción y desarrollo)

> **⚠️ Importante antes de ejecutar `npm run start`**: `npm run start` (`next start -H 127.0.0.1 -p 3000`) **NO carga variables de entorno automáticamente** si no existe un fichero `.env.local` en la raíz del proyecto. Carga siempre las tres variables (`MONGODB_URI`, `MONGODB_DB` y `APP_URL`) en tu terminal antes de iniciar el servidor, o crea una copia local desde `.env.example`.

### Opción A — Variables en sesión de **PowerShell (Windows)** (recomendada)

```powershell
$env:MONGODB_URI = "mongodb://127.0.0.1:27017"
$env:MONGODB_DB  = "reparto_gastos"
$env:APP_URL     = "http://127.0.0.1:3000"

npm run build
npm run start
```

### Opción B — Variables en **Bash / Linux / macOS**

```bash
npm run build
MONGODB_URI=mongodb://127.0.0.1:27017 MONGODB_DB=reparto_gastos APP_URL=http://127.0.0.1:3000 npm run start
```

### Opción C — Copiar `.env.example` a `.env.local` (ignorado por Git, sin secretos)

```powershell
# PowerShell
Copy-Item .env.example .env.local
npm run build
npm run start
```

```bash
# Bash / Linux / macOS
cp .env.example .env.local
npm run build
npm run start
```

### Modo desarrollo

```powershell
$env:MONGODB_URI = "mongodb://127.0.0.1:27017"
$env:MONGODB_DB  = "reparto_gastos"
$env:APP_URL     = "http://127.0.0.1:3000"
npm run dev
```

### Comprobación obligatoria tras arrancar (antes de abrir el navegador o crear grupos)

En una segunda terminal verifica que MongoDB responde correctamente:

```powershell
curl.exe -sS -i http://127.0.0.1:3000/api/health
```

Respuesta esperada (`200 OK`):

```http
HTTP/1.1 200 OK
cache-control: no-store
content-type: application/json

{"status":"ok","database":"connected","timestamp":"2026-12-29T06:45:04.183Z"}
```

Abre [http://127.0.0.1:3000](http://127.0.0.1:3000) en dos pestañas lado a lado para probar la sincronización en vivo.

---

## 🔌 Endpoints, mutaciones y comandos de verificación

| Ruta / Acción | Método / Tipo | Respuestas verificadas | Descripción |
|---|---|---|---|
| `/` | `GET` (SSR/Static) | `200 HTML` | Portada con creación y búsqueda de grupos |
| `/grupos/[groupName]` | `GET` (Dynamic) | `200 HTML` (streaming + `not-found.tsx` con `noindex` si no existe) / `307` redirección canónica | Panel del grupo: miembros, gastos, balances, transferencias y SSE |
| `/api/health` | `GET` (JSON) | `200 ok` / `503 DB_UNAVAILABLE` | Healthcheck con ping real `{ ping: 1 }` a MongoDB |
| `/api/grupos/[groupName]/events` | `GET` (SSE) | `200 text/event-stream` / `400 INVALID_SLUG` / `404 GROUP_NOT_FOUND` / `503 SERVER_SHUTTING_DOWN` | Stream SSE con `retry: 3000`, `connected`, `heartbeat` cada `10 s` y eventos del grupo |
| `createGroupAction`, `findGroupAction` | Server Actions | `303 redirect` (fuera de `try/catch`) / error inline | Alta de grupo (slug único) y búsqueda |
| `addMemberAction`, `addExpenseAction`, `deleteExpenseAction` | Server Actions | `{ ok: true, ... }` + evento SSE + `revalidatePath` / error inline | Mutaciones persistentes con integridad de grupo |

### Comandos reales de verificación con `curl.exe` (PowerShell)

```powershell
# 1) Healthcheck (200 OK con MongoDB activo)
curl.exe -sS -i http://127.0.0.1:3000/api/health

# 2) Error 400 — slug inválido en SSE (validación estricta sin normalizar caracteres prohibidos)
curl.exe -sS -i http://127.0.0.1:3000/api/grupos/slug_invalido!/events
# -> HTTP/1.1 400 Bad Request
#    {"status":"error","code":"INVALID_SLUG","message":"El nombre del grupo no tiene un formato válido."}

# 3) Error 404 real en API SSE — grupo inexistente
curl.exe -sS -i http://127.0.0.1:3000/api/grupos/no-existe-123/events
# -> HTTP/1.1 404 Not Found
#    {"status":"error","code":"GROUP_NOT_FOUND","message":"El grupo indicado no existe."}

# 4) Vista de grupo inexistente en App Router (streaming por loading.tsx -> HTTP 200 + UI not-found.tsx + noindex)
curl.exe -sS -D - -o NUL http://127.0.0.1:3000/grupos/no-existe-123
# -> HTTP/1.1 200 OK (transmite skeleton y a continuación not-found.tsx con <meta name="robots" content="noindex">)

# 5) Stream SSE en vivo sobre un grupo existente (corta a los 3 s mostrando cabeceras, retry y connected)
curl.exe -sS -N --max-time 3 -D - http://127.0.0.1:3000/api/grupos/<slug-del-grupo>/events
```

Salida real verificada del stream SSE:

```http
HTTP/1.1 200 OK
cache-control: no-cache, no-transform
connection: keep-alive
content-type: text/event-stream; charset=utf-8
x-accel-buffering: no
Transfer-Encoding: chunked

retry: 3000

event: connected
data: {"type":"connected","groupSlug":"smoke-shutdown-grupo","timestamp":"2026-12-29T16:20:16.928Z"}
```

### Ejemplo de uso del reparto determinista (`10,00 €` entre 3 miembros)

1. Crea el grupo `cena-equipo` y añade a `Ana`, `Bruno` y `Clara` (en ese orden).
2. Apunta un gasto de `10,00 €` (`1000` céntimos) pagado por `Ana`.
3. `lib/settlement.ts` asigna el resto (`1000 % 3 = 1` céntimo) de forma determinista por `createdAt ASC, id ASC`:
   - **Ana**: Pagado `10,00 €` · Cuota `3,34 €` · Balance neto **`+6,66 €`**
   - **Bruno**: Pagado `0,00 €` · Cuota `3,33 €` · Balance neto **`-3,33 €`**
   - **Clara**: Pagado `0,00 €` · Cuota `3,33 €` · Balance neto **`-3,33 €`**
   - Invariante verificado: `666 - 333 - 333 = 0`.
4. **Transferencias mínimas sugeridas**:
   - `Bruno → Ana`: **`3,33 €`**
   - `Clara → Ana`: **`3,33 €`**

---

## 🧪 Tests, cobertura, mutación y CI

### Comandos de verificación automatizada

```bash
npm run lint           # ESLint 10 + eslint-config-next 16.5.3 (0 warnings)
npm run typecheck      # next typegen && tsc --noEmit
npm test               # Vitest (unitarios + integración contra mongodb-memory-server)
npm run test:coverage  # Suite completa + informe V8 + coverage/cobertura-coverage.xml
node scripts/benchmark-settlement.mjs  # Benchmark reproducible (N = 10, 50, 200)
```

### Cobertura vigente (`npm run test:coverage`)

- **Resultado**: **`9/9` ficheros de test, `42/42` tests en verde** (sin necesidad de MongoDB externo; utiliza `mongodb-memory-server` con aislamiento por colección).
- **Resumen global**:
  - **Líneas**: **`89.67 %`** (`504/562`)
  - **Sentencias**: `89.33 %` (`511/572`)
  - **Ramas**: `80.07 %` (`213/266`)
  - **Funciones**: `92.22 %` (`83/90`)
- **Módulos críticos**: `lib/` (`93.53 %` líneas), `lib/settlement.ts` (`97.93 %`), `lib/validation.ts` (`98.14 %`), `lib/sse-state.ts` (`100 %`), `lib/format.ts` (`100 %`), `lib/env.ts` (`100 %`), `/api/health` (`100 %`), `/api/grupos/[groupName]/events` (`88.40 %`), `lib/db/` (`85.98 %`), `lib/actions/` (`81.17 %`).
- **Prueba de mutación manual (`lib/settlement.ts`)**: omitir temporalmente `+ (i < remainder ? 1 : 0)` hizo fallar **`3/5` tests** de inmediato por violación del invariante `sum(balances) === 0`; tras revertir, `5/5` volvieron a verde.
- **Integración continua ([`.gitlab-ci.yml`](.gitlab-ci.yml))**: configurada para el runner compartido `tags: [cloudrun]` (ejecutor shell sin Docker), con `set -euo pipefail`, caché de `.npm/` y `.cache/mongodb-binaries/` (`MONGOMS_DOWNLOAD_DIR`), ejecutando `lint`, `typecheck`, `test:coverage` y `build`, publicando el porcentaje `Lines` y `coverage/cobertura-coverage.xml`.

---

## 🧭 Decisiones técnicas, benchmarks y uso de IA

Las decisiones de arquitectura, las mediciones cuantitativas repetidas y la revisión crítica del código asistido por IA están documentadas en detalle en el repositorio:

- **ADRs ([`docs/adr/`](docs/adr/))**:
  - [ADR-0001 — Tiempo real con SSE y `EventBus` en memoria vs. Change Streams / Redis](docs/adr/0001-sse-eventbus-memoria-vs-alternativas.md): incluye el trade-off de instancia única y la solución al apagado limpio de `next start` (`start-server.js` no invoca `closeAllConnections()` en producción).
  - [ADR-0002 — Dinero en céntimos enteros y liquidación determinista `O(N log N)`](docs/adr/0002-dinero-entero-y-settlement-determinista.md): aritmética entera, resto determinista y límite honesto frente al mínimo global NP-completo.
  - [ADR-0003 — Server Actions, formularios controlados en React 19, DTOs planos y `redirect()`](docs/adr/0003-server-actions-dtos-y-redirects.md): prevención de `form.reset()` en error, `NEXT_REDIRECT` fuera de `try/catch` e índices únicos.
  - [ADR-0004 — Next.js 16 (`cacheComponents: false`, `loading.tsx`) y CI shell sin Docker](docs/adr/0004-nextjs16-streaming-loading-y-ci-sin-docker.md): contraste `HTTP 200` streaming vs `HTTP 404` API y compatibilidad de `engines.node` en `cloudrun`.
- **Justificación cuantitativa ([`docs/benchmarks.md`](docs/benchmarks.md))**: 2 pasadas completas con `node scripts/benchmark-settlement.mjs` (`N = 10, 50, 200`): reducción de transferencias de **`-97.50 %` a `-99.88 %`** respecto a liquidación sin neteo y aceleración **`2.23x–2.84x`** en `N = 200` frente a greedy con `.sort()`.
- **Uso de IA y revisión crítica ([`docs/uso-de-ia.md`](docs/uso-de-ia.md))**: tabla detallada `borrador / hallazgo → cambio → motivo` con las correcciones reales efectuadas (compatibilidad CI, `TS2737`, `strictGroupSlugSchema`, auto-reset de React 19 y doble causa raíz SSE al pulsar `Ctrl+C`).
- **Especificación spec-first**: [`AGENTS.md`](AGENTS.md).

<!-- BEGIN cc:que-se-valora -->
¡Hola! Aquí te explico qué miraremos con lupa cuando corrijamos tu proyecto de "Reparto Gastos".

## 📋 Qué se valora

Lo que más pesa es que tu aplicación funcione tal y como se pide en el enunciado, resolviendo el problema de reparto de gastos de forma correcta y completa. También es muy importante que tu código esté bien estructurado y sea fácil de entender, mostrando que has pensado en cómo organizarlo. Le daremos un peso importante a tu vídeo demo, donde nos enseñarás cómo funciona tu aplicación y qué hace. Finalmente, aunque con un peso menor, valoraremos que nos expliques tus decisiones y cómo has documentado tu proyecto.

Recuerda que el enunciado del proyecto es la guía principal, y la evaluación no penalizará por cosas que no se pidan explícitamente allí.
<!-- END cc:que-se-valora -->
