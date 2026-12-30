# ADR-0004: Next.js 16 (`cacheComponents: false`, `loading.tsx`) y CI shell sin Docker

- **Estado**: Aceptada
- **Fecha**: 2026-12-29

## Contexto

El proyecto se construye sobre Next.js `16.5.3` (que en su plantilla por defecto activa `cacheComponents: true` y `partialPrefetching: true`) y debe ejecutarse tanto en local (Windows, Node `v24.18.0`, MongoDB servicio Windows `Server 8.2`) como en el runner compartido de GitLab del curso (`tags: [cloudrun]`), que usa ejecutor **shell sin Docker** (ignora `image:` y `services:`) y puede ejecutar Node 20/22 LTS.

## Decisión

1. **`cacheComponents: false` explícito en `next.config.ts`**:
   - Tras consultar `node_modules/next/dist/docs/` (`cacheComponents.md`, `migrating-to-cache-components.md`, `loading.md`), se desactiva `cacheComponents` y se omite `partialPrefetching` (que lanza error de validación sin `cacheComponents: true`).
   - Motivo: todas las rutas de negocio (`/grupos/[groupName]`, `/api/grupos/[groupName]/events`, `/api/health`) dependen de estado vivo en MongoDB; con `cacheComponents: false` se puede declarar `export const dynamic = 'force-dynamic'` de forma explícita y evitar que `<Activity mode="hidden">` retenga estado de rutas anteriores.
   - Tailwind CSS v4 (`4.3.3`) se configura mediante `turbopack.rules["*.css"]` con `@tailwindcss/turbopack` sin `postcss.config.mjs`.

2. **Comportamiento documentado de `loading.tsx` + `notFound()` frente a la API SSE**:
   - Se mantiene `app/grupos/[groupName]/loading.tsx` para ofrecer skeletons explícitos durante la navegación (`fn_estados_intermedios_ui`).
   - Tal como documenta `loading.md` y se verificó literalmente con `curl.exe -sS -D - -o NUL http://127.0.0.1:3000/grupos/no-existe-123`, la presencia de `loading.tsx` inicia el streaming HTML con `HTTP/1.1 200 OK` y transmite después la vista `not-found.tsx` con `<meta name="robots" content="noindex">`.
   - En paralelo, los endpoints JSON/SSE aplican validación estricta (`strictGroupSlugSchema` sin normalizar caracteres inválidos): `GET /api/grupos/slug_invalido!/events` responde `HTTP/1.1 400 Bad Request` (`INVALID_SLUG`) y `GET /api/grupos/no-existe-123/events` responde `HTTP/1.1 404 Not Found` (`GROUP_NOT_FOUND`).

3. **Compatibilidad de dependencias y pipeline CI shell sin Docker (`.gitlab-ci.yml`)**:
   - Al auditar `node_modules/*/package.json`, `mongodb@8.0.0` exige `engines.node >=22.24.0` y `vitest@5.1.2` exige `>=22.12.0` además de entrar en conflicto `ERESOLVE` con `@types/node@^20` de Next.js 16. Se fijaron `mongodb@^7.10.1` (`>=20.19.0`, incluye tipos propios `mongodb.d.ts`), `vitest@^4.1.12` + `@vitest/coverage-v8@^4.1.12` (`^20 || ^22 || >=24`) y `mongodb-memory-server@^12.1.0` (`>=20.19.0`), con `0` vulnerabilidades en `npm audit`.
   - `.gitlab-ci.yml` utiliza `default: tags: [cloudrun]` (sin `image:` ni `services:`), `set -euo pipefail`, caché de `.npm/` y `.cache/mongodb-binaries/` (`MONGOMS_DOWNLOAD_DIR`), ejecuta `lint`, `typecheck`, `test:coverage` y `build`, extrae cobertura con `/Lines\s*:\s*([0-9]+(?:\.[0-9]+)?)%/` y publica `coverage/cobertura-coverage.xml`.

## Consecuencias

- **Positivas**: builds reproducibles sin depender de fuentes externas en `app/layout.tsx`, pruebas de integración reales contra MongoDB en memoria dentro del runner shell sin Docker, compatibilidad uniforme entre Node 20.19+, 22 y 24, y cero errores de caché en datos financieros del grupo.
- **Negativas / trade-off**: las visitas HTTP directas a `/grupos/<inexistente>` devuelven `200` en streaming con UI 404 + `noindex` (en lugar de `404` antes de streaming) a cambio de mantener `loading.tsx` automático a nivel de segmento. Para clientes HTTP/API que necesiten estado `404` estricto, `/api/grupos/[groupName]/events` devuelve `404 GROUP_NOT_FOUND`.
