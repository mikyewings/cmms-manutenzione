"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { FREQ_UNITS } from "@/lib/plans";
import { WO_PRIORITY, parseChecklist } from "@/lib/wo";
import { runPreventiveGeneration } from "@/lib/preventiva";

export type PlanFormState = { error?: string } | null;

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

function revalidateAll(id?: string) {
  revalidatePath("/scadenzario");
  if (id) revalidatePath(`/scadenzario/${id}`);
  revalidatePath("/odl");
  revalidatePath("/");
}

export async function savePlan(_prev: PlanFormState, fd: FormData): Promise<PlanFormState> {
  await requireRole("responsabile");
  const id = str(fd, "id") || null;
  const nodeId = str(fd, "node_id");
  const name = str(fd, "name").slice(0, 200);
  const unit = str(fd, "freq_unit");
  const interval = Math.round(Number(str(fd, "freq_interval")));
  const lead = Math.round(Number(str(fd, "lead_days") || "0"));
  const nextDue = str(fd, "next_due");
  const priority = str(fd, "priority") || "media";
  const isLegal = fd.get("is_legal") === "on";

  if (!nodeId) return { error: "Scegli l'asset o l'ubicazione." };
  if (!name) return { error: "Scrivi il nome del piano." };
  if (!FREQ_UNITS.includes(unit as never)) return { error: "Frequenza non valida." };
  if (!Number.isFinite(interval) || interval < 1 || interval > 1000) return { error: "L'intervallo deve essere un numero da 1 in su." };
  if (!Number.isFinite(lead) || lead < 0 || lead > 365) return { error: "L'anticipo deve essere tra 0 e 365 giorni." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDue)) return { error: "Indica la prossima scadenza." };
  if (!WO_PRIORITY.includes(priority as never)) return { error: "Priorità non valida." };

  const row = {
    node_id: nodeId,
    name,
    category: str(fd, "category").slice(0, 80) || null,
    description: str(fd, "description").slice(0, 4000) || null,
    freq_unit: unit,
    freq_interval: interval,
    basis: str(fd, "basis") === "ultimo_completamento" ? "ultimo_completamento" : "data_fissa",
    lead_days: lead,
    next_due: nextDue,
    is_legal: isLegal,
    legal_reference: isLegal ? str(fd, "legal_reference").slice(0, 300) || null : null,
    default_assignee: str(fd, "default_assignee") || null,
    priority,
    checklist: parseChecklist(str(fd, "checklist")).map(({ text, answer_type, unit }) => ({ text, answer_type, unit })),
    active: id ? fd.get("active") === "on" : true,
  };

  const supabase = await createClient();
  const res = id
    ? await supabase.from("plans").update(row).eq("id", id).select("id").single()
    : await supabase.from("plans").insert(row).select("id").single();
  if (res.error) return { error: res.error.message };

  // se la scadenza è già vicina l'OdL nasce subito, senza aspettare la notte
  await runPreventiveGeneration();
  revalidateAll(res.data.id);
  redirect(`/scadenzario/${res.data.id}?salvato=1`);
}

export async function generateNow() {
  await requireRole("responsabile");
  const n = await runPreventiveGeneration();
  revalidateAll();
  redirect(`/scadenzario?generati=${n}`);
}

export async function deletePlan(fd: FormData) {
  await requireRole("responsabile");
  const supabase = await createClient();
  // gli OdL già creati restano nello storico (plan_id torna vuoto)
  await supabase.from("plans").delete().eq("id", str(fd, "id"));
  revalidateAll();
  redirect("/scadenzario");
}
