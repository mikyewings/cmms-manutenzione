import { NextResponse } from "next/server";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { xlsxResponse } from "@/lib/excel-export";
import { DUE_LABEL, dueState, frequencyLabel, romeToday, type ScheduleRow } from "@/lib/plans";
import { STATUS_LABEL, formatDate } from "@/lib/wo";
import { personName, type Person } from "@/lib/people";

export async function GET() {
  const me = await getProfile();
  if (!me || !me.active || me.role !== "responsabile") return new NextResponse("Non autorizzato", { status: 403 });
  const supabase = await createClient();
  const [{ data, error }, { data: people }] = await Promise.all([
    supabase.from("plan_schedule").select("*").order("due_on").limit(5000),
    supabase.from("profiles").select("id, full_name, email, role"),
  ]);
  if (error) return new NextResponse("Scadenzario non disponibile", { status: 500 });
  const today = romeToday();
  const rows = ((data ?? []) as ScheduleRow[]).map((r) => ({
    stato: r.active ? DUE_LABEL[dueState(r, today)] : "Disattivato",
    scadenza: formatDate(r.due_on),
    piano: r.name,
    categoria: r.category ?? "",
    legge: r.is_legal ? "Sì" : "No",
    riferimento: r.legal_reference ?? "",
    codice: r.node_code,
    asset: r.node_name,
    frequenza: frequencyLabel(r.freq_unit, r.freq_interval),
    ultimo: formatDate(r.last_done_on),
    odl: r.open_wo_number ? `${r.open_wo_number} (${STATUS_LABEL[r.open_wo_status!]})` : "",
    assegnatario: r.default_assignee ? personName((people as Person[] | null)?.find((p) => p.id === r.default_assignee)) : "",
  }));
  return xlsxResponse(`scadenzario-${today}.xlsx`, "Scadenzario", [
    { header: "Stato", key: "stato", width: 12 },
    { header: "Scadenza", key: "scadenza", width: 12 },
    { header: "Piano", key: "piano", width: 40 },
    { header: "Categoria", key: "categoria", width: 20 },
    { header: "Di legge", key: "legge", width: 9 },
    { header: "Riferimento normativo", key: "riferimento", width: 30 },
    { header: "Codice", key: "codice", width: 14 },
    { header: "Asset / ubicazione", key: "asset", width: 30 },
    { header: "Frequenza", key: "frequenza", width: 22 },
    { header: "Ultima esecuzione", key: "ultimo", width: 14 },
    { header: "OdL aperto", key: "odl", width: 20 },
    { header: "Assegnatario", key: "assegnatario", width: 22 },
  ], rows);
}
