# ADR-0002: Dinero en céntimos enteros y algoritmo de liquidación determinista

- **Estado**: Aceptada
- **Fecha**: 2026-12-29

## Contexto

Una aplicación de reparto de gastos debe evitar errores clásicos de coma flotante IEEE-754 (como `0.1 + 0.2 = 0.30000000000000004` o `19.99 * 100 = 1998.9999999999998`), definir explícitamente qué ocurre cuando un gasto no es divisible de forma exacta entre `N` miembros (por ejemplo, `10,00 €` entre `3` personas deja `1` céntimo sobrante) y producir siempre la misma lista de transferencias mínimas independientemente del orden en que MongoDB o el cliente entreguen los documentos.

## Decisión

1. **Almacenamiento y aritmética exclusivamente en céntimos enteros (`amountCents`)**:
   - Todos los gastos, balances (`paidCents`, `shareCents`, `netCents`) y transferencias se almacenan y calculan como enteros seguros en céntimos (`EUR`).
   - El parseo de entrada en `lib/validation.ts` (`parseEuroToCents`) opera sobre cadenas mediante expresión regular estricta (`/^\d+(?:[.,]\d{1,2})?$/`), nunca con `parseFloat(raw) * 100`. Acepta punto o coma decimal (`"19.99" -> 1999`, `"10,5" -> 1050`), limpia ceros a la izquierda (`"00000010" -> 1000`) y rechaza cero, negativos, notación científica (`1e5`), `>2` decimales, decimales incompletos (`"10."`, `".50"`), separadores de miles ambiguos (`"1.000,50"`, `"1,000.50"`) e importes superiores a `100_000_000` céntimos (`1.000.000,00 €`), controlando desbordamiento por longitud de parte entera (`<= 7` dígitos) sin requerir literales `BigInt`.
   - El formateo de salida (`lib/format.ts`) usa `Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })`, normalizando `-0` a `0` y sustituyendo `\u00a0`/`\u202f` por espacio ASCII.

2. **Reparto determinista del resto e invariante de conservación**:
   - En `lib/settlement.ts` (`calculateGroupSettlement`, módulo 100 % puro sin imports de MongoDB ni Node), los miembros se ordenan determinísticamente por `createdAt ASC, id ASC`.
   - Para cada gasto de `amountCents` entre `N` miembros: `base = Math.floor(amountCents / N)` y `remainder = amountCents % N`; los primeros `remainder` miembros asumen `+1` céntimo (`1000 / 3 -> 334, 333, 333`).
   - Se valida defensivamente que cada gasto tenga `amountCents` entero seguro positivo y `paidBy` existente en el grupo, se normaliza `-0` a `0` y se verifica en runtime el invariante `sum(balances.netCents) === 0`.

3. **Emparejamiento greedy `O(N log N)` con heaps máximos deterministas**:
   - Se separan acreedores (`netCents > 0`) y deudores (`netCents < 0`) en dos heaps binarios máximos con desempate determinista (`remainingCents DESC`, `createdAt ASC`, `memberId ASC`).
   - En cada iteración se liquida `min(debtor, creditor)`, eliminando al menos un participante por paso y garantizando como máximo `max(0, N - 1)` transferencias y saldo residual `0` exacto para todos los miembros.

## Consecuencias

- **Positivas**: cero deriva de redondeo; resultados idénticos al invertir entradas; invariante `sum(balances) === 0` comprobado en runtime y en 60 escenarios pseudoaleatorios con semilla fija; prueba de mutación manual confirmó que omitir `+1` del resto rompe `3/5` tests inmediatamente; benchmark en `docs/benchmarks.md` verifica una reducción de transferencias de `-97,50 %` a `-99,88 %` frente a liquidación sin neteo y mejora `2,23x–2,84x` en `N = 200` frente a greedy con reordenación `.sort()`.
- **Límite matemático asumido**: el algoritmo greedy garantiza `<= N - 1` transferencias y es óptimo en la mayoría de casos prácticos, pero encontrar el mínimo global absoluto cuando existen subconjuntos disjuntos cuya suma neta es exactamente cero equivale al problema de partición en subconjuntos de suma cero (**NP-completo**). Para grupos reales de reparto de gastos, priorizar `O(N log N)` determinista sobre búsqueda exponencial `O(3^N)` ofrece latencia submilisegundo (`~0,1–1,1 ms` hasta `N = 200`) y comportamiento predecible.
