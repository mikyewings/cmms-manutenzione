import Link from "next/link";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, Notice, PageTitle } from "@/components/ui";
import { OPEN_STATUSES, formatDate } from "@/lib/wo";
import { DUE_LABEL, DUE_STYLE, addDays, dueState, dueText, romeToday, type ScheduleRow } from "@/lib/plans";
import { runPreventiveGeneration } from "@/lib/preventiva";

function Stat({ label, value, href, alert }: { label: string; value: number; href: string; alert?: boolean }) {
  return (
    <Link href={href} className={`rounded-xl border bg-white p-4 shadow-sm hover:border-blue-300 ${alert && value ? "border-red-200" : "border-slate-200"}`}>
      <p className={`text-sm ${alert && value ? "text-red-700" : "text-slate-500"}`}>{label}</p>
      <p className={`text-3xl font-semibold ${alert && value ? "text-red-700" : ""}`}>{value}</p>
    </Link>
  );
}

export default async function Home() {
  const me = await requireRole();
  if (me.role === "tecnico") redirect("/odl");
  if (me.role === "richiedente")
    return (
      <>
        <PageTitle>Ciao {me.full_name || me.email}</PageTitle>
        <Card>
          <p className="text-sm text-slate-700">Per segnalare un guasto inquadra con il telefono il QR Code applicato sulla macchina o sull&apos;impianto.</p>
        </Card>
      </>
    );

  await runPreventiveGeneration();
  const supabase = await createClient();
  const today = romeToday();
  const since90 = addDays(today, -90);
  const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const [nuove, aperti, scaduti, daChiudere, assets, schedule, recent] = await Promise.all([
    count(supabase.from("requests").select("id", { count: "exact", head: true }).eq("status", "nuova")),
    count(supabase.from("work_orders").select("id", { count: "exact", head: true }).in("status", OPEN_STATUSES)),
    count(supabase.from("work_orders").select("id", { count: "exact", head: true }).in("status", OPEN_STATUSES).lt("due_date", today)),
    count(supabase.from("work_orders").select("id", { count: "exact", head: true }).eq("status", "completato")),
    count(supabase.from("nodes").select("id", { count: "exact", head: true }).in("type", ["asset", "componente"])),
    supabase.from("plan_schedule").select("*").eq("active", true).lte("due_on", addDays(today, 120)).order("due_on").limit(200),
    supabase.from("work_orders").select("type, downtime_minutes, time_entries(hours)").gte("completed_at", since90).limit(5000),
  ]);

  const due = ((schedule.data ?? []) as ScheduleRow[]).map((r) => ({ ...r, st: dueState(r, today) }));
  const legalLate = due.filter((r) => r.is_legal && r.st === "scaduta").length;
  const legalSoon = due.filter((r) => r.is_legal && r.st === "in_scadenza").length;
  const upcoming = due.filter((r) => r.st !== "ok").slice(0, 10);

  const done = (recent.data ?? []) as { type: string; downtime_minutes: number | null; time_entries: { hours: number }[] }[];
  const prev = done.filter((w) => w.type === "preventiva").length;
  const corr = done.length - prev;
  const hours = done.reduce((s, w) => s + w.time_entries.reduce((a, t) => a + Number(t.hours), 0), 0);
  const downtime = done.reduce((s, w) => s + (w.downtime_minutes ?? 0), 0);
  const prevPct = done.length ? Math.round((prev / done.length) * 100) : 0;

  return (
    <>
      <PageTitle
        actions={
          <>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- download di un file Excel, non una pagina */}
            <a href="/odl/export" className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm">Esporta OdL in Excel</a>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- download di un file Excel, non una pagina */}
            <a href="/scadenzario/export" className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm">Esporta scadenzario</a>
          </>
        }
      >
        Ciao {me.full_name || me.email}
      </PageTitle>
      {schedule.error && (
        <div className="mb-4"><Notice kind="error">Scadenzario non attivo: va eseguita la migrazione 0003 nel database.</Notice></div>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Segnalazioni da valutare" value={nuove} href="/segnalazioni" alert />
        <Stat label="OdL aperti" value={aperti} href="/odl" />
        <Stat label="OdL scaduti" value={scaduti} href="/odl" alert />
        <Stat label="Completati da verificare" value={daChiudere} href="/odl?vista=chiusi" />
        <Stat label="Scadenze di legge scadute" value={legalLate} href="/scadenzario?vista=legge" alert />
        <Stat label="Scadenze di legge in arrivo" value={legalSoon} href="/scadenzario?vista=legge" />
        <Stat label="Asset registrati" value={assets} href="/asset" />
        <Stat label="Piani in scadenza o scaduti" value={upcoming.length} href="/scadenzario" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[3fr_2fr]">
        <Card>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="font-semibold">Scadenze da tenere d&apos;occhio</h2>
            <Link href="/scadenzario" className="text-sm text-blue-700 hover:underline">Scadenzario</Link>
          </div>
          {upcoming.length === 0 ? (
            <p className="text-sm text-slate-500">Nessuna scadenza vicina.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {upcoming.map((r) => (
                <li key={r.id}>
                  <Link href={r.open_wo_id ? `/odl/${r.open_wo_id}` : `/scadenzario/${r.id}`} className="flex min-h-11 flex-wrap items-center gap-x-2 py-2 text-sm hover:underline">
                    <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${DUE_STYLE[r.st]}`}>{DUE_LABEL[r.st]}</span>
                    {r.is_legal && <span className="rounded-md bg-purple-100 px-2 py-0.5 text-xs font-semibold text-purple-800">Di legge</span>}
                    <span className="font-medium">{r.name}</span>
                    <span className="text-slate-500">{r.node_name}</span>
                    <span className={`ml-auto ${r.st === "scaduta" ? "font-semibold text-red-700" : "text-slate-600"}`}>
                      {formatDate(r.due_on)} · {dueText(r.due_on, today)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h2 className="mb-2 font-semibold">Ultimi 90 giorni</h2>
          <p className="text-sm text-slate-600">Ordini di lavoro completati: <strong>{done.length}</strong></p>
          {done.length > 0 && (
            <div className="mt-2">
              <div className="flex h-3 overflow-hidden rounded-full bg-slate-200" role="img" aria-label={`Preventiva ${prevPct}%, correttiva ${100 - prevPct}%`}>
                <div className="bg-blue-700" style={{ width: `${prevPct}%` }} />
              </div>
              <div className="mt-1 flex justify-between text-sm">
                <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-blue-700" />Preventiva {prev} ({prevPct}%)</span>
                <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-slate-300" />Correttiva {corr}</span>
              </div>
            </div>
          )}
          <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
            <div><dt className="text-slate-500">Ore lavorate</dt><dd className="text-lg font-semibold">{hours.toLocaleString("it-IT")}</dd></div>
            <div><dt className="text-slate-500">Fermo macchina</dt><dd className="text-lg font-semibold">{Math.round(downtime / 60).toLocaleString("it-IT")} h</dd></div>
          </dl>
          <p className="mt-2 text-xs text-slate-500">Più preventiva e meno correttiva vuol dire meno guasti imprevisti.</p>
        </Card>
      </div>
    </>
  );
}
