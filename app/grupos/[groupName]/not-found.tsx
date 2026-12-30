import Link from "next/link";

export default function GroupNotFound() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col items-center px-4 py-16 text-center sm:px-6">
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-8 shadow-xs">
        <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
          Error 404 · Grupo no encontrado
        </span>
        <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-slate-900">
          No encontramos este grupo
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Comprueba que el nombre del enlace esté bien escrito o crea un grupo
          nuevo para empezar a repartir gastos.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
          >
            Volver al inicio
          </Link>
        </div>
      </div>
    </main>
  );
}
