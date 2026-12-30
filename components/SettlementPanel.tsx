"use client";

import { formatCentsEUR } from "@/lib/format";
import type { GroupSettlementDto } from "@/lib/types";
import { LiveStatusBadge } from "./LiveStatusBadge";

interface SettlementPanelProps {
  groupSlug: string;
  settlement: GroupSettlementDto;
  expenseCount: number;
}

export function SettlementPanel({
  groupSlug,
  settlement,
  expenseCount,
}: SettlementPanelProps) {
  const { totalExpensesCents, balances, transactions } = settlement;
  const hasMembers = balances.length > 0;
  const hasExpenses = expenseCount > 0;
  const isAllSettled = hasMembers && hasExpenses && transactions.length === 0;

  return (
    <section
      aria-labelledby="settlement-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h2
            id="settlement-heading"
            className="text-lg font-bold tracking-tight text-slate-900"
          >
            Panel de liquidación
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Total acumulado:{" "}
            <strong className="font-semibold text-slate-800">
              {formatCentsEUR(totalExpensesCents)}
            </strong>{" "}
            ({expenseCount} {expenseCount === 1 ? "gasto" : "gastos"})
          </p>
        </div>

        <LiveStatusBadge groupSlug={groupSlug} />
      </div>

      {/* Balances por miembro */}
      <div className="mt-5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Balances por miembro
        </h3>

        {!hasMembers ? (
          <div className="mt-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-6 text-center">
            <p className="text-sm font-medium text-slate-700">
              Sin miembros para calcular balances
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Añade integrantes al grupo y registra gastos para ver el resumen
              individual.
            </p>
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[340px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2 pr-3">Miembro</th>
                  <th className="px-2 py-2 text-right">Pagado</th>
                  <th className="px-2 py-2 text-right">Cuota</th>
                  <th className="py-2 pl-2 text-right">Balance neto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {balances.map((balance) => {
                  const netClass =
                    balance.netCents > 0
                      ? "text-emerald-700"
                      : balance.netCents < 0
                        ? "text-rose-700"
                        : "text-slate-600";
                  const netPrefix = balance.netCents > 0 ? "+" : "";

                  return (
                    <tr key={balance.memberId}>
                      <td className="py-2.5 pr-3 font-medium text-slate-900">
                        {balance.name}
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-slate-700">
                        {formatCentsEUR(balance.paidCents)}
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-slate-700">
                        {formatCentsEUR(balance.shareCents)}
                      </td>
                      <td
                        className={`py-2.5 pl-2 text-right font-semibold tabular-nums ${netClass}`}
                      >
                        {netPrefix}
                        {formatCentsEUR(balance.netCents)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Lista mínima de transferencias */}
      <div className="mt-6 border-t border-slate-100 pt-5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Transferencias sugeridas
        </h3>

        {!hasMembers || !hasExpenses ? (
          <p className="mt-3 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
            Cuando se registren gastos, calcularemos aquí la lista mínima de
            pagos para cuadrar las cuentas.
          </p>
        ) : isAllSettled ? (
          <div
            role="status"
            className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-center"
          >
            <p className="text-sm font-bold text-emerald-900">
              ¡Todas las cuentas están saldadas!
            </p>
            <p className="mt-1 text-xs text-emerald-700">
              No hace falta realizar ninguna transferencia pendiente entre los
              miembros.
            </p>
          </div>
        ) : (
          <ul
            className="mt-3 space-y-2"
            aria-label="Lista de transferencias para saldar cuentas"
          >
            {transactions.map((tx) => (
              <li
                key={`${tx.fromMemberId}->${tx.toMemberId}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-100 bg-emerald-50/50 px-4 py-3"
              >
                <div className="flex items-center gap-2 text-sm text-slate-800">
                  <span className="font-semibold text-rose-700">
                    {tx.fromName}
                  </span>
                  <span aria-hidden="true" className="text-slate-400">
                    →
                  </span>
                  <span className="font-semibold text-emerald-800">
                    {tx.toName}
                  </span>
                </div>
                <span className="rounded-lg bg-white px-2.5 py-1 text-sm font-bold tabular-nums text-slate-900 shadow-2xs ring-1 ring-emerald-200">
                  {formatCentsEUR(tx.amountCents)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
