# ADR-0003: Server Actions, formularios controlados en React 19, DTOs planos y `redirect()`

- **Estado**: Aceptada
- **Fecha**: 2026-12-29

## Contexto

El enunciado propone utilizar **Server Actions** (`lib/actions/`) como capa de mutaciones en lugar de una API REST completa, manteniendo separada la capa de acceso a datos (`lib/db/`) y la presentación (`components/`). Durante el desarrollo sobre Next.js `16.5.3` + React `19.3.1` concurren cuatro riesgos técnicos habituales:

1. En Next.js App Router, `redirect()` lanza un error de control interno (`NEXT_REDIRECT`); si se invoca dentro de un bloque `try/catch`, el `catch` captura la redirección e impide navegar.
2. En React 19, `<form action={formAction}>` ejecuta un `form.reset()` nativo al concluir la acción, incluso cuando la Server Action devuelve `{ ok: false }` por error de validación o duplicado, borrando lo que el usuario acababa de escribir.
3. Pasar instancias de `ObjectId`, `Date` o `Map` desde Server Components o Server Actions a componentes `'use client'` viola la serialización de React Server Components o provoca fallos de hidratación.
4. Al no existir autenticación (el slug es la clave de acceso), las mutaciones deben impedir referencias cruzadas entre grupos distintos e impedir duplicados por mayúsculas o espacios.

## Decisión

1. **`redirect()` estrictamente fuera de `try/catch`**:
   - En `lib/actions/groups.ts` (`createGroupAction`, `findGroupAction`) y `app/grupos/[groupName]/page.tsx`, todas las consultas y mutaciones se ejecutan dentro de `try/catch` devolviendo un `ActionState` serializable en error, y la llamada a `redirect('/grupos/' + slug)` queda estructuralmente fuera del bloque `try/catch`. Verificado mediante tests de integración con mock que lanza `NEXT_REDIRECT`.
2. **Inputs controlados con reset condicionado a `result.ok === true`**:
   - `CreateGroupForm`, `FindGroupForm`, `AddMemberForm` y `AddExpenseForm` utilizan `useState` controlado y envuelven la Server Action en `useActionState`, limpiando los campos únicamente cuando `result.ok === true` (manteniendo un `paidBy` válido en `AddExpenseForm`). Así se evita tanto el borrado indeseado en errores de React 19 como el antipatrón `setState` dentro de `useEffect` (regla `react-hooks/set-state-in-effect` de ESLint 10).
   - Se prohíben `alert()`, `confirm()` y `prompt()` nativos; la eliminación de gastos usa confirmación inline en `ExpensesList.tsx`.
3. **Frontera estricta de DTOs serializables**:
   - `lib/db/*` mapea inmediatamente `GroupDoc`/`MemberDoc`/`ExpenseDoc` a DTOs planos (`id: string`, `createdAt: string` ISO-8601). Ningún `ObjectId`, `Date` ni `Map` cruza hacia `'use client'` (en `ExpensesList.tsx`, el `Map` de lookup se construye localmente en el cliente a partir de `MemberDto[]`).
   - El formateo de fechas en `lib/format.ts` fija `timeZone = 'Europe/Madrid'` para garantizar coincidencia exacta entre SSR, cliente en UTC-5 y CI en UTC.
4. **Integridad en base de datos y dominio**:
   - `ensureIndexes(db)` (`WeakMap<Db, Promise<void>>` idempotente sobre `globalThis`) crea índices únicos en `groups.slug` y `members { groupId: 1, normalizedName: 1 }`, más índice compuesto `expenses { groupId: 1, createdAt: 1 }`.
   - `addExpenseToGroup` comprueba pertenencia de `paidBy` al `groupId` (`422 MEMBER_NOT_IN_GROUP`); `deleteExpenseFromGroup` filtra siempre por `{ _id, groupId }` (`404 EXPENSE_NOT_FOUND`); `parseObjectId` rechaza identificadores mal formados con `400 INVALID_ID` sin filtrar errores BSON.

## Consecuencias

- **Positivas**: formularios reactivos con errores inline, conservación íntegra de campos ante fallos, cero warnings de hidratación o ESLint y aislamiento estricto entre grupos verificado por tests de integración.
- **Negativas**: controlar los campos en cliente añade algo más de código en formularios respecto a inputs no controlados, pero resulta imprescindible para una buena UX en React 19 ante errores de validación.
