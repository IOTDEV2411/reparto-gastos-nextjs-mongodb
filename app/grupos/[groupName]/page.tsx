import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AddExpenseForm } from "@/components/AddExpenseForm";
import { AddMemberForm } from "@/components/AddMemberForm";
import { CopyGroupLinkButton } from "@/components/CopyGroupLinkButton";
import { ExpensesList } from "@/components/ExpensesList";
import { MembersList } from "@/components/MembersList";
import { SettlementPanel } from "@/components/SettlementPanel";
import { findGroupBySlug, listGroupSnapshotBySlug } from "@/lib/db/groups";
import { formatIsoDateES } from "@/lib/format";
import { groupSlugSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

interface GroupPageProps {
  params: Promise<{ groupName: string }>;
}

function safeDecodeParam(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: GroupPageProps): Promise<Metadata> {
  const { groupName } = await params;
  const decoded = safeDecodeParam(groupName);
  const parsedSlug =
    decoded !== null ? groupSlugSchema.safeParse(decoded) : null;

  if (!parsedSlug || !parsedSlug.success) {
    return { title: "Grupo no encontrado · Reparto de Gastos" };
  }

  const group = await findGroupBySlug(parsedSlug.data);
  if (!group) {
    return { title: "Grupo no encontrado · Reparto de Gastos" };
  }

  return {
    title: `${group.name} · Reparto de Gastos`,
    description:
      group.description ||
      `Gastos compartidos y liquidación en vivo del grupo ${group.name}.`,
  };
}

export default async function GroupPage({ params }: GroupPageProps) {
  const { groupName } = await params;
  const decoded = safeDecodeParam(groupName);

  if (decoded === null) {
    notFound();
  }

  const parsedSlug = groupSlugSchema.safeParse(decoded);
  if (!parsedSlug.success) {
    notFound();
  }

  if (decoded !== parsedSlug.data) {
    redirect(`/grupos/${parsedSlug.data}`);
  }

  const snapshot = await listGroupSnapshotBySlug(parsedSlug.data);
  if (!snapshot) {
    notFound();
  }

  const { group, members, expenses, settlement } = snapshot;

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <Link
              href="/"
              className="font-medium text-emerald-700 hover:underline"
            >
              ← Inicio
            </Link>
            <span aria-hidden="true">/</span>
            <code className="rounded bg-slate-100 px-2 py-0.5 font-mono text-slate-700">
              {group.slug}
            </code>
          </div>

          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            {group.name}
          </h1>

          {group.description && (
            <p className="mt-1 text-sm text-slate-600">{group.description}</p>
          )}

          <p className="mt-2 text-xs text-slate-400">
            Creado el {formatIsoDateES(group.createdAt)} · {members.length}{" "}
            {members.length === 1 ? "miembro" : "miembros"} · {expenses.length}{" "}
            {expenses.length === 1 ? "gasto" : "gastos"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CopyGroupLinkButton groupSlug={group.slug} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <section
            aria-labelledby="members-heading"
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2
                id="members-heading"
                className="text-lg font-bold tracking-tight text-slate-900"
              >
                Miembros
              </h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                {members.length}
              </span>
            </div>

            <AddMemberForm groupSlug={group.slug} />

            <div className="mt-4">
              <MembersList members={members} />
            </div>
          </section>

          <section
            aria-labelledby="add-expense-heading"
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
          >
            <h2
              id="add-expense-heading"
              className="mb-4 text-lg font-bold tracking-tight text-slate-900"
            >
              Apuntar un gasto
            </h2>
            <AddExpenseForm groupSlug={group.slug} members={members} />
          </section>
        </div>

        <div className="space-y-6 lg:col-span-7">
          <SettlementPanel
            groupSlug={group.slug}
            settlement={settlement}
            expenseCount={expenses.length}
          />

          <section
            aria-labelledby="expenses-heading"
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2
                id="expenses-heading"
                className="text-lg font-bold tracking-tight text-slate-900"
              >
                Gastos del grupo
              </h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                {expenses.length}
              </span>
            </div>

            <ExpensesList
              groupSlug={group.slug}
              expenses={expenses}
              members={members}
            />
          </section>
        </div>
      </div>
    </main>
  );
}
