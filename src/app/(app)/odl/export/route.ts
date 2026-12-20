import { NextResponse, type NextRequest } from "next/server";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { xlsxResponse } from "@/lib/excel-export";
import { romeToday } from "@/lib/plans";
import { PRIORITY_LABEL, STATUS_LABEL, formatDate, type WorkOrder } from "@/lib/wo";
import { personName, type Person } from "@/lib/people";

type Row = WorkOrder & { nodes: { code: string; name: string } | null; time_entries: { hours: number }[] };

/** Tutti gli OdL creati negli ultimi N giorni (default 365), con ore e fermo macchina. */
export async function GET(request: NextRequest) {
  const me = await getProfile();
  if (!me || !me.active || me.role !== "responsabile") return new NextResponse("Non autorizzato", { status: 403 });
  const days = Math.min(3650, Math.max(1, Number(request.nextUrl.searchParams.get("giorni")) || 365));
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const supabase = await createClient();
  const [{ data, error }, { data: people }] = await Promise.all([
    supabase
      .from("work_orders")
      .select("*, nodes(code, name), time_entries(hours)")
      .gte("created_at", since)
      .order("number", { ascending: false })
      .limit(10000),
    supabase.from("profiles").select("id, full_name, email, role"),
  ]);
  if (error) return new NextResponse("Errore di lettura", { status: 500 });
  const rows = ((data ?? []) as Row[]).map((w) => ({
    numero: w.number,
    titolo: w.title,
    tipo: w.type === "preventiva" ? "Preventiva" : "Correttiva",
    stato: STATUS_LABEL[w.status],
    priorita: PRIORITY_LABEL[w.priority],
    codice: w.nodes?.code ?? "",
    asset: w.nodes?.name ?? "",
    assegnato: w.assigned_to ? personName((people as Person[] | null)?.find((p) => p.id === w.assigned_to)) : "",
    creato: formatDate(w.created_at),
    scadenza: formatDate(w.due_date),
    completato: formatDate(w.completed_at),
    chiuso: formatDate(w.closed_at),
    ore: w.time_entries.reduce((s, t) => s + Number(t.hours), 0),
    fermo: w.downtime_minutes ?? "",
  }));
  return xlsxResponse(`ordini-di-lavoro-${romeToday()}.xlsx`, "Ordini di lavoro", [
    { header: "Numero", key: "numero", width: 9 },
    { header: "Titolo", key: "titolo", width: 40 },
    { header: "Tipo", key: "tipo", width: 12 },
    { header: "Stato", key: "stato", width: 15 },
    { header: "Priorità", key: "priorita", width: 10 },
    { header: "Codice", key: "codice", width: 14 },
    { header: "Asset / ubicazione", key: "asset", width: 30 },
    { header: "Assegnato a", key: "assegnato", width: 22 },
    { header: "Creato il", key: "creato", width: 12 },
    { header: "Scadenza", key: "scadenza", width: 12 },
    { header: "Completato il", key: "completato", width: 13 },
    { header: "Chiuso il", key: "chiuso", width: 12 },
    { header: "Ore lavorate", key: "ore", width: 12 },
    { header: "Minuti di fermo", key: "fermo", width: 14 },
  ], rows);
}
