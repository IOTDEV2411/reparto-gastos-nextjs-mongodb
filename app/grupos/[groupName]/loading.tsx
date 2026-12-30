export default function GroupLoading() {
  return (
    <main
      aria-busy="true"
      aria-label="Cargando datos del grupo"
      className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6"
    >
      <div className="mb-6 animate-pulse rounded-2xl border border-slate-200 bg-white p-6">
        <div className="h-4 w-36 rounded bg-slate-200" />
        <div className="mt-3 h-8 w-64 rounded bg-slate-200" />
        <div className="mt-2 h-4 w-80 max-w-full rounded bg-slate-100" />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <div className="animate-pulse rounded-2xl border border-slate-200 bg-white p-6">
            <div className="h-5 w-28 rounded bg-slate-200" />
            <div className="mt-4 h-10 w-full rounded-xl bg-slate-100" />
            <div className="mt-4 flex gap-2">
              <div className="h-8 w-20 rounded-full bg-slate-100" />
              <div className="h-8 w-24 rounded-full bg-slate-100" />
              <div className="h-8 w-16 rounded-full bg-slate-100" />
            </div>
          </div>

          <div className="animate-pulse rounded-2xl border border-slate-200 bg-white p-6">
            <div className="h-5 w-36 rounded bg-slate-200" />
            <div className="mt-4 space-y-3">
              <div className="h-10 w-full rounded-xl bg-slate-100" />
              <div className="grid grid-cols-2 gap-3">
                <div className="h-10 rounded-xl bg-slate-100" />
                <div className="h-10 rounded-xl bg-slate-100" />
              </div>
              <div className="h-10 w-full rounded-xl bg-slate-200" />
            </div>
          </div>
        </div>

        <div className="space-y-6 lg:col-span-7">
          <div className="animate-pulse rounded-2xl border border-slate-200 bg-white p-6">
            <div className="h-5 w-44 rounded bg-slate-200" />
            <div className="mt-4 space-y-2.5">
              <div className="h-8 w-full rounded bg-slate-100" />
              <div className="h-8 w-full rounded bg-slate-100" />
              <div className="h-12 w-full rounded-xl bg-emerald-50" />
            </div>
          </div>

          <div className="animate-pulse rounded-2xl border border-slate-200 bg-white p-6">
            <div className="h-5 w-36 rounded bg-slate-200" />
            <div className="mt-4 space-y-2.5">
              <div className="h-14 w-full rounded-xl bg-slate-100" />
              <div className="h-14 w-full rounded-xl bg-slate-100" />
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
