import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";
import { sendMail } from "@/lib/mail";
import { DUE_LABEL, addDays, dueState, dueText, romeToday, type ScheduleRow } from "@/lib/plans";
import { formatDate } from "@/lib/wo";

/**
 * Avvisi giornalieri, chiamato da Vercel Cron (vercel.json) con l'intestazione
 * "Authorization: Bearer <CRON_SECRET>". Senza la variabile CRON_SECRET non fa nulla.
 * Qui non c'è un utente collegato: l'accesso con chiave di servizio è protetto dal segreto.
 *
 * 1. genera gli OdL preventivi in scadenza (se pg_cron non l'ha già fatto);
 * 2. manda a ogni tecnico l'elenco degli OdL preventivi creati per lui nelle ultime 24 ore;
 * 3. il lunedì manda ai responsabili il riepilogo delle scadenze di legge scadute o in arrivo.
 */
function authorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) return new NextResponse("Non autorizzato", { status: 401 });
  const admin = createAdminClient();
  const gen = await admin.rpc("generate_preventive_work_orders");
  if (gen.error) return NextResponse.json({ error: gen.error.message }, { status: 500 });

  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const [{ data: wos }, { data: people }] = await Promise.all([
    admin
      .from("work_orders")
      .select("id, number, title, due_date, assigned_to")
      .not("plan_id", "is", null)
      .not("assigned_to", "is", null)
      .gte("created_at", since),
    admin.from("profiles").select("id, email, role, active"),
  ]);
  const emailOf = (id: string) => people?.find((p) => p.id === id && p.active)?.email;

  const byTech = new Map<string, typeof wos>();
  for (const w of wos ?? []) byTech.set(w.assigned_to!, [...(byTech.get(w.assigned_to!) ?? []), w]);
  for (const [tech, list] of byTech) {
    const lines = (list ?? []).map((w) => `- OdL ${w.number}: ${w.title} (scadenza ${formatDate(w.due_date)})`).join("\n");
    await sendMail(emailOf(tech), `Manutenzioni programmate: ${list!.length} nuov${list!.length === 1 ? "o OdL" : "i OdL"}`, `Ti sono stati assegnati questi ordini di lavoro preventivi:\n${lines}`, "/odl");
  }

  const today = romeToday();
  const isMonday = new Date(`${today}T12:00:00Z`).getUTCDay() === 1;
  let digest = 0;
  if (isMonday) {
    const { data: sched } = await admin
      .from("plan_schedule")
      .select("*")
      .eq("active", true)
      .eq("is_legal", true)
      .lte("due_on", addDays(today, 120))
      .order("due_on");
    const due = ((sched ?? []) as ScheduleRow[]).filter((r) => dueState(r, today) !== "ok");
    digest = due.length;
    if (due.length) {
      const lines = due.map((r) => `- [${DUE_LABEL[dueState(r, today)]}] ${r.name}, ${r.node_name}: ${formatDate(r.due_on)} (${dueText(r.due_on, today)})`).join("\n");
      for (const p of people ?? []) {
        if (p.role === "responsabile" && p.active) await sendMail(p.email, `Scadenze di legge: ${due.length} da seguire`, `Riepilogo settimanale dello scadenzario:\n${lines}`, "/scadenzario?vista=legge");
      }
    }
  }
  return NextResponse.json({ generati: gen.data?.length ?? 0, avvisi_tecnici: byTech.size, scadenze_riepilogo: digest });
}
