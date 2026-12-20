import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadAssignees, personName } from "@/lib/people";
import { Card, PageTitle, Select } from "@/components/ui";
import { PriorityBadge, StatusBadge } from "@/components/wo-badges";
import { OPEN_STATUSES, formatDate, isOverdue, type WorkOrder } from "@/lib/wo";

type Row = WorkOrder & { nodes: { name: string } | null };

export default async function WorkOrdersPage({ searchParams }: PageProps<"/odl">) {
  const me = await requireRole("responsabile", "tecnico");
  const sp = await searchParams;
  const view = sp.vista === "chiusi" ? "chiusi" : "aperti";
  const tech = typeof sp.tecnico === "string" ? sp.tecnico : "";
  const supabase = await createClient();
  let q = supabase
    .from("work_orders")
    .select("*, nodes(name)")
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(200);
  q = view === "aperti" ? q.in("status", OPEN_STATUSES) : q.in("status", ["completato", "chiuso"]);
  if (me.role === "tecnico") q = q.eq("assigned_to", me.id);
  else if (tech) q = tech === "nessuno" ? q.is("assigned_to", null) : q.eq("assigned_to", tech);
  const { data } = await q;
  const rows = (data ?? []) as Row[];
  const people = me.role === "responsabile" ? await loadAssignees() : [];
  const nameOf = (id: string | null) => personName(people.find((p) => p.id === id));
  const tab = (v: string, label: string) => (
    <Link
      href={`/odl?vista=${v}${tech ? `&tecnico=${tech}` : ""}`}
      className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm ${view === v ? "bg-blue-700 font-semibold text-white" : "border border-slate-300 bg-white"}`}
    >
      {label}
    </Link>
  );

  return (
    <>
      <PageTitle
        actions={
          me.role === "responsabile" && (
            <Link href="/odl/nuovo" className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white">Nuovo OdL</Link>
          )
        }
      >
        {me.role === "tecnico" ? "I miei ordini di lavoro" : "Ordini di lavoro"}
      </PageTitle>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {tab("aperti", view === "aperti" ? `Da fare (${rows.length})` : "Da fare")}
        {tab("chiusi", "Completati e chiusi")}
        {me.role === "responsabile" && (
          <form className="ml-auto flex items-center gap-2">
            <input type="hidden" name="vista" value={view} />
            <Select name="tecnico" defaultValue={tech} aria-label="Filtra per tecnico">
              <option value="">Tutti i tecnici</option>
              <option value="nessuno">Da assegnare</option>
              {people.map((p) => <option key={p.id} value={p.id}>{personName(p)}</option>)}
            </Select>
            <button className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm">Filtra</button>
          </form>
        )}
      </div>
      {rows.length === 0 ? (
        <Card><p className="text-sm text-slate-500">Nessun ordine di lavoro.</p></Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((w) => {
            const late = isOverdue(w);
            return (
              <li key={w.id}>
                <Link href={`/odl/${w.id}`} className={`block rounded-xl border bg-white p-4 shadow-sm hover:border-blue-300 ${late || w.priority === "urgente" ? "border-red-200" : "border-slate-200"}`}>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <PriorityBadge priority={w.priority} />
                    <span className="font-medium text-slate-600">{w.type === "preventiva" ? "Preventiva" : "Correttiva"}</span>
                    <StatusBadge status={w.status} />
                    <span className="ml-auto text-slate-500">OdL {w.number}</span>
                  </div>
                  <p className="mt-1 font-semibold">{w.title}</p>
                  <p className="text-sm text-slate-500">
                    {w.nodes?.name}
                    {me.role === "responsabile" && ` · ${nameOf(w.assigned_to)}`}
                  </p>
                  {w.due_date && (
                    <p className={`text-sm ${late ? "font-semibold text-red-700" : "text-slate-600"}`}>
                      {late ? "Scaduto il " : "Scade il "}{formatDate(w.due_date)}
                    </p>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
