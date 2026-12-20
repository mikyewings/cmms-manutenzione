import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadAllNodes, nodeOptions } from "@/lib/nodes";
import { loadAssignees, personName } from "@/lib/people";
import { checklistToText, frequencyLabel, type Plan } from "@/lib/plans";
import { formatDate, type WoStatus } from "@/lib/wo";
import { Card, Notice, PageTitle } from "@/components/ui";
import { StatusBadge } from "@/components/wo-badges";
import { ConfirmButton } from "@/components/confirm-button";
import { PlanForm } from "../plan-form";
import { deletePlan } from "../actions";

export default async function PlanPage({ params, searchParams }: PageProps<"/scadenzario/[id]">) {
  await requireRole("responsabile");
  const { id } = await params;
  const { salvato } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.from("plans").select("*").eq("id", id).single();
  if (!data) notFound();
  const plan = data as Plan;
  const [rows, people, { data: history }] = await Promise.all([
    loadAllNodes(),
    loadAssignees(),
    supabase
      .from("work_orders")
      .select("id, number, status, due_date, completed_at, assigned_to")
      .eq("plan_id", id)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  return (
    <>
      <Link href="/scadenzario" className="text-sm text-slate-500 hover:underline">Scadenzario</Link>
      <PageTitle
        actions={
          <Link href={`/scadenzario/nuovo?copia=${id}`} className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm">
            Copia su un altro asset
          </Link>
        }
      >
        {plan.name}
        <span className="ml-2 text-sm font-normal text-slate-500">{frequencyLabel(plan.freq_unit, plan.freq_interval)}</span>
      </PageTitle>
      {salvato && <div className="mb-4"><Notice kind="ok">Piano salvato. Se la scadenza è vicina l&apos;ordine di lavoro è già stato creato.</Notice></div>}

      <Card className="mb-4">
        <h2 className="mb-2 text-sm font-semibold">Interventi eseguiti e in corso</h2>
        {history?.length ? (
          <ul className="divide-y divide-slate-100 text-sm">
            {history.map((w) => (
              <li key={w.id}>
                <Link href={`/odl/${w.id}`} className="flex min-h-11 flex-wrap items-center gap-2 py-1.5 hover:underline">
                  <span className="text-slate-500">OdL {w.number}</span>
                  <StatusBadge status={w.status as WoStatus} />
                  <span>scadenza {formatDate(w.due_date)}</span>
                  {w.completed_at && <span className="text-slate-500">· fatto il {formatDate(w.completed_at)}</span>}
                  <span className="ml-auto text-slate-500">{personName(people.find((p) => p.id === w.assigned_to))}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">
            Nessun ordine di lavoro ancora. Verrà creato in automatico {plan.lead_days} giorni prima del {formatDate(plan.next_due)}.
          </p>
        )}
      </Card>

      <Card>
        <PlanForm
          nodes={nodeOptions(rows)}
          people={people.map((p) => ({ id: p.id, label: personName(p) }))}
          defaults={{ ...plan, checklist: checklistToText(plan.checklist ?? []) }}
        />
      </Card>

      <form action={deletePlan} className="mt-6">
        <input type="hidden" name="id" value={id} />
        <ConfirmButton variant="danger" message="Eliminare il piano? Gli ordini di lavoro già creati restano nello storico.">Elimina piano</ConfirmButton>
      </form>
    </>
  );
}
