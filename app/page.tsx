import { CreateGroupForm } from "@/components/CreateGroupForm";
import { FindGroupForm } from "@/components/FindGroupForm";

export default function HomePage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      <section className="mx-auto max-w-3xl text-center">
        <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
          Gastos compartidos en vivo
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
          Divide gastos en grupo y salda cuentas con el mínimo de transferencias
        </h1>
        <p className="mt-3 text-base text-slate-600">
          Crea un grupo con un nombre único, comparte el enlace y apunta lo que
          paga cada persona. Todos ven los balances y pagos recomendados al
          instante, sin recargar y sin cuentas de usuario.
        </p>
      </section>

      <section
        aria-label="Crear o acceder a un grupo"
        className="mt-10 grid gap-6 md:grid-cols-2"
      >
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-5">
            <h2 className="text-lg font-bold text-slate-900">
              Crear un grupo nuevo
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Elige un nombre único fácil de recordar para tu viaje, piso o cena.
            </p>
          </div>
          <CreateGroupForm />
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-5">
            <h2 className="text-lg font-bold text-slate-900">
              Entrar a un grupo existente
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              ¿Ya te compartieron un nombre de grupo? Escríbelo para acceder
              directamente.
            </p>
          </div>
          <FindGroupForm />
        </div>
      </section>

      <section
        aria-labelledby="how-it-works-heading"
        className="mt-12 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8"
      >
        <h2
          id="how-it-works-heading"
          className="text-base font-bold text-slate-900"
        >
          Cómo funciona en 3 pasos
        </h2>

        <ol className="mt-5 grid gap-5 sm:grid-cols-3">
          <li className="rounded-xl bg-slate-50 p-4">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-xs font-bold text-white">
              1
            </span>
            <h3 className="mt-3 text-sm font-bold text-slate-900">
              Crea y comparte
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Genera un enlace único por grupo y pásalo al resto de participantes
              sin registros ni contraseñas.
            </p>
          </li>

          <li className="rounded-xl bg-slate-50 p-4">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-xs font-bold text-white">
              2
            </span>
            <h3 className="mt-3 text-sm font-bold text-slate-900">
              Apunta cada gasto
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Registra el concepto, el importe en euros y quién pagó. Trabajamos
              en céntimos enteros sin errores de redondeo.
            </p>
          </li>

          <li className="rounded-xl bg-slate-50 p-4">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-xs font-bold text-white">
              3
            </span>
            <h3 className="mt-3 text-sm font-bold text-slate-900">
              Liquida en vivo
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              El panel calcula los balances y la lista mínima de transferencias,
              actualizando todas las pestañas abiertas mediante SSE.
            </p>
          </li>
        </ol>
      </section>
    </main>
  );
}
