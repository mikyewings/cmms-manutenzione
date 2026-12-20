import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadAssignees, personName } from "@/lib/people";
import { runPreventiveGeneration } from "@/lib/preventiva";
import { DUE_LABEL, DUE_STYLE, dueState, dueText, frequencyLabel, romeToday, type ScheduleRow } from "@/lib/plans";
import { formatDate } from "@/lib/wo";
import { Button, Card, Notice, PageTitle } from "@/components/ui";
import { generateNow } from "./actions";

export default async function SchedulePage({ searchParams }: PageProps<"/scadenzario">) {
  await requireRole("responsabile");
  const sp = await searchParams;
  const view = sp.vista === "legge" ? "legge" : sp.vista === "spenti" ? "spenti" : "tutti";
  const generati = typeof sp.generati === "string" ? Number(sp.generati) : null;
  await runPreventiveGeneration();

  const supabase = await createClient();
  let q = supabase.from("plan_schedule").select("*").order("due_on").limit(1000);
  if (view === "spenti") q = q.eq("active", false);
  else q = q.eq("active", true);
  if (view === "legge") q = q.eq("is_legal", true);
  const [{ data, error }, people] = await Promise.all([q, loadAssignees()]);
  const rows = (data ?? []) as ScheduleRow[];
  const today = romeToday();
  const late = rows.filter((r) => r.active && dueState(r, today) === "scaduta").length;
  const soon = rows.filter((r) => r.active && dueState(r, today) === "in_scadenza").length;

  const tab = (v: string, label: string) => (
    <Link
      href={`/scadenzario?vista=${v}`}
      className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm ${view === v ? "bg-blue-700 font-semibold text-white" : "border border-slate-300 bg-white"}`}
    >
      {label}
    </Link>
  );

  return (
    <>
      <PageTitle
        actions={
          <>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- download di un file Excel, non una pagina */}
            <a href="/scadenzario/export" className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm">Esporta in Excel</a>
            <Link href="/scadenzario/nuovo" className="inline-flex min-h-11 items-center rounded-lg bg-blue-700 px-4 text-sm font-medium text-white">Nuovo piano</Link>
          </>
        }
      >
        Scadenzario e manutenzione preventiva
      </PageTitle>

      {error && <div className="mb-4"><Notice kind="error">Lo scadenzario non è disponibile: va eseguita la migrazione 0003 nel database.</Notice></div>}
      {generati !== null && (
        <div className="mb-4">
          <Notice kind="ok">{generati === 0 ? "Nessun nuovo ordine di lavoro da creare." : `Creati ${generati} ordini di lavoro preventivi.`}</Notice>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {tab("tutti", "Tutti i piani")}
        {tab("legge", "Solo scadenze di legge")}
        {tab("spenti", "Disattivati")}
        <form action={generateNow} className="ml-auto">
          <Button variant="secondary" title="Lo fa già il sistema ogni notte">Genera OdL in scadenza ora</Button>
        </form>
      </div>

      {view !== "spenti" && (late > 0 || soon > 0) && (
        <p className="mb-3 text-sm">
          {late > 0 && <span className="mr-3 font-semibold text-red-700">{late} scadut{late === 1 ? "a" : "e"}</span>}
          {soon > 0 && <span className="text-amber-800">{soon} in scadenza</span>}
        </p>
      )}

      {rows.length === 0 ? (
        <Card>
          <p className="text-sm text-slate-600">
            {view === "spenti" ? "Nessun piano disattivato." : "Nessun piano. Crea il primo, ad esempio partendo dal modello per gli estintori."}
          </p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((r) => {
            const st = dueState(r, today);
            const who = people.find((p) => p.id === r.default_assignee);
            return (
              <li key={r.id}>
                <Link href={`/scadenzario/${r.id}`} className={`block rounded-xl border bg-white p-4 shadow-sm hover:border-blue-300 ${st === "scaduta" && r.active ? "border-red-300" : "border-slate-200"}`}>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {r.active && <span className={`rounded-md px-2 py-0.5 font-semibold ${DUE_STYLE[st]}`}>{DUE_LABEL[st]}</span>}
                    {r.is_legal && <span className="rounded-md bg-purple-100 px-2 py-0.5 font-semibold text-purple-800">Di legge</span>}
                    {r.category && <span className="font-medium text-slate-600">{r.category}</span>}
                    <span className="ml-auto text-slate-500">{frequencyLabel(r.freq_unit, r.freq_interval)}</span>
                  </div>
                  <p className="mt-1 font-semibold">{r.name}</p>
                  <p className="text-sm text-slate-500">
                    <span className="font-mono text-xs">{r.node_code}</span> {r.node_name} · {who ? personName(who) : "da assegnare"}
                  </p>
                  <p className={`text-sm ${st === "scaduta" && r.active ? "font-semibold text-red-700" : "text-slate-700"}`}>
                    Scadenza {formatDate(r.due_on)} ({dueText(r.due_on, today)})
                    {r.open_wo_number && <span className="text-slate-500"> · OdL {r.open_wo_number} aperto</span>}
                    {r.last_done_on && <span className="text-slate-500"> · ultimo fatto il {formatDate(r.last_done_on)}</span>}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
