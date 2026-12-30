import type { MemberDto } from "@/lib/types";

interface MembersListProps {
  members: MemberDto[];
}

export function MembersList({ members }: MembersListProps) {
  if (members.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-6 text-center">
        <p className="text-sm font-medium text-slate-700">
          Todavía no hay miembros en este grupo
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Añade al menos una persona arriba para empezar a apuntar gastos compartidos.
        </p>
      </div>
    );
  }

  return (
    <ul className="flex flex-wrap gap-2" aria-label="Miembros del grupo">
      {members.map((member) => (
        <li
          key={member.id}
          className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-800"
        >
          <span
            aria-hidden="true"
            className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800"
          >
            {member.name.charAt(0).toUpperCase()}
          </span>
          <span>{member.name}</span>
        </li>
      ))}
    </ul>
  );
}
