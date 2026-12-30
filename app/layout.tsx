import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Reparto de Gastos — Cuentas claras en grupo",
  description:
    "Comparte gastos en grupo sin registro, calcula las transferencias mínimas en EUR y sigue los cambios en tiempo real.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-slate-50 text-slate-900">
        <header className="border-b border-slate-200 bg-white/90 backdrop-blur">
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 text-base font-bold tracking-tight text-slate-900 transition hover:text-emerald-700"
            >
              <span
                aria-hidden="true"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-600 text-sm font-extrabold text-white shadow-xs"
              >
                €
              </span>
              <span>Reparto de Gastos</span>
            </Link>

            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
              Sin registro · EUR (€)
            </span>
          </div>
        </header>

        <div className="flex-1">{children}</div>

        <footer className="border-t border-slate-200 bg-white">
          <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-slate-500 sm:px-6">
            <p>Reparto de Gastos · Liquidación determinista en céntimos (EUR)</p>
            <p>Actualización en tiempo real mediante Server-Sent Events</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
