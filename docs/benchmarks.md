# Benchmarks de liquidación (`lib/settlement.ts`)

Medición cuantitativa reproducible del algoritmo real de liquidación de deudas en `lib/settlement.ts` frente a dos alternativas ingenuas documentables, con el objetivo de justificar con números tanto el neteo previo de saldos como el emparejamiento greedy `O(N log N)` con heaps binarios deterministas.

---

## 1. Método reproducible y entorno

- **Script**: [`scripts/benchmark-settlement.mjs`](../scripts/benchmark-settlement.mjs) (sin dependencias adicionales).
- **Comando exacto**:
  ```bash
  node scripts/benchmark-settlement.mjs
  ```
- **Carga del código real**: transpila en memoria [`lib/types.ts`](../lib/types.ts) y [`lib/settlement.ts`](../lib/settlement.ts) mediante `typescript.transpileModule` (paquete `typescript` ya presente en `devDependencies`), midiendo exactamente la función `calculateGroupSettlement` usada en producción.
- **Entorno medido**:
  - **Node.js**: `v24.18.0`
  - **Sistema operativo / arquitectura**: `win32 x64`
  - **CPU**: `Intel(R) Core(TM) i7-1065G7 CPU @ 1.30GHz`
  - **Semilla base determinista**: `20260705` (generador PRNG Mulberry32)
  - **Escenarios evaluados**:
    - `N = 10` miembros, `E = 40` gastos (`80` escenarios, warmup `15`)
    - `N = 50` miembros, `E = 200` gastos (`60` escenarios, warmup `10`)
    - `N = 200` miembros, `E = 800` gastos (`40` escenarios, warmup `8`)
- **Algoritmos comparados sobre exactamente las mismas entradas**:
  1. **Heaps `O(N log N)` [real]**: `calculateGroupSettlement` en `lib/settlement.ts` (validaciones defensivas, reparto en céntimos enteros con resto determinista, aserción `sum(balances) === 0` y dos heaps máximos deterministas).
  2. **Greedy `.sort` `O(N² log N)`**: mismo neteo de saldos en céntimos, pero reordenando acreedores y deudores con `Array.prototype.sort` en cada iteración.
  3. **Sin neteo `O(E · N)`**: liquidación directa gasto a gasto sin consolidar balances (cada gasto genera hasta `N - 1` transferencias hacia el pagador).

---

## 2. Resultados de las 2 pasadas completas

Para controlar la variabilidad del JIT y de la planificación de CPU en equipo portátil, se ejecutaron **2 pasadas independientes completas**.

### Transferencias resultantes (idénticas en ambas pasadas por determinismo)

| Tamaño del grupo | Heaps `O(N log N)` [real] (media / máx.) | Greedy `.sort` `O(N² log N)` (media / máx.) | Sin neteo `O(E · N)` (media / máx.) | Reducción vs. sin neteo |
|---|---:|---:|---:|---:|
| `N = 10`, `E = 40` | `9.0` / `9` (`<= N-1`) | `9.0` / `9` | `360.0` / `360` | **-97.50 %** |
| `N = 50`, `E = 200` | `48.9` / `49` (`<= N-1`) | `48.9` / `49` | `9800.0` / `9800` | **-99.50 %** |
| `N = 200`, `E = 800` | `195.4` / `198` (`<= N-1`) | `195.4` / `198` | `159095.1` / `159200` | **-99.88 %** |

### Latencia (`p50` y `p95` en ms) — Pasada 1 vs. Pasada 2

| Tamaño | Algoritmo | Pasada 1 `p50` (ms) | Pasada 1 `p95` (ms) | Pasada 2 `p50` (ms) | Pasada 2 `p95` (ms) | Speedup `p50` Heaps vs. `.sort` (P1 / P2) |
|---|---|---:|---:|---:|---:|---:|
| `N = 10`, `E = 40` | Heaps `O(N log N)` [real] | `0.098` | `0.191` | `0.113` | `0.267` | `0.56x` / `0.33x` |
| `N = 10`, `E = 40` | Greedy `.sort` `O(N² log N)` | `0.055` | `0.112` | `0.038` | `0.102` | — |
| `N = 10`, `E = 40` | Sin neteo `O(E · N)` | `0.019` | `0.072` | `0.018` | `0.065` | — |
| `N = 50`, `E = 200` | Heaps `O(N log N)` [real] | `0.158` | `0.274` | `0.279` | `0.469` | `1.52x` / `0.90x` |
| `N = 50`, `E = 200` | Greedy `.sort` `O(N² log N)` | `0.240` | `0.411` | `0.251` | `0.500` | — |
| `N = 50`, `E = 200` | Sin neteo `O(E · N)` | `0.252` | `1.511` | `0.339` | `1.462` | — |
| `N = 200`, `E = 800` | Heaps `O(N log N)` [real] | **`0.492`** | **`1.214`** | **`1.067`** | **`1.866`** | **`2.84x` / `2.23x`** |
| `N = 200`, `E = 800` | Greedy `.sort` `O(N² log N)` | `1.395` | `2.342` | `2.374` | `3.345` | — |
| `N = 200`, `E = 800` | Sin neteo `O(E · N)` | `10.524` | `40.398` | `6.889` | `28.516` | — |

---

## 3. Conclusiones

1. **Impacto funcional del neteo**: consolidar saldos y emparejar extremos recorta el número de pagos reales entre un **97.50 %** (`360 -> 9` en `N = 10`) y un **99.88 %** (`159.095 -> 195` en `N = 200`), respetando en todos los escenarios la cota `tx <= N - 1`.
2. **Escalado asintótico `O(N log N)` vs. `O(N² log N)`**:
   - Para grupos pequeños (`N = 10`), los dos enfoques operan en torno a `0.04–0.11 ms` (imperceptible frente al I/O de red/BD); la función real incluye además validaciones defensivas de dominio (`Number.isSafeInteger`, pertenencia de `paidBy`, `sum === 0`) y la instanciación de los heaps, lo que explica el coste fijo mínimo de `~0.06 ms`.
   - En `N = 50` ambos algoritmos se cruzan (`~0.16–0.28 ms`).
   - En **`N = 200`**, el heap binario `O(N log N)` supera consistentemente a la reordenación `.sort()` en ambas pasadas (**`2.84x`** en Pasada 1 y **`2.23x`** en Pasada 2) y es entre **6,4x y 21,4x** más rápido en `p50` (y hasta **33x** en `p95`) que generar transferencias sin neteo.
3. **Presupuesto de latencia**: incluso para grupos grandes de `200` miembros y `800` gastos, `calculateGroupSettlement` se ejecuta en `~0.5–1.1 ms` (`p50`) y `< 1.9 ms` (`p95`), permitiendo calcular el snapshot al vuelo en cada lectura sin necesitar caché ni materialización previa.

---

## 4. Límites honestos de la medición

- **Variabilidad en CPU portátil**: las cifras absolutas cambian entre pasadas (p. ej. `0.492 ms` vs. `1.067 ms` en `N = 200`) debido a gestión térmica/turbo, GC de V8 y carga en segundo plano de Windows; lo verdaderamente estable son los conteos deterministas de transferencias y las tendencias relativas (`2.84x` / `2.23x` en `N = 200`).
- **Benchmark puramente en memoria**: mide exclusivamente el coste CPU de `lib/settlement.ts` sin incluir latencia de consultas MongoDB, serialización RSC ni renderizado del navegador.
- **Mínimo global NP-completo**: el benchmark compara contra alternativas polinómicas; no evalúa un solver exacto exponencial `O(3^N)` de partición en subconjuntos disjuntos de suma cero (ver [ADR-0002](adr/0002-dinero-entero-y-settlement-determinista.md)).
