"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { sendMail } from "@/lib/mail";
import { WO_PRIORITY, WO_STATUS, parseChecklist, type WoStatus } from "@/lib/wo";

export type WoFormState = { error?: string } | null;

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

async function notifyAssignee(assigneeId: string | null, number: number, title: string, id: string) {
  if (!assigneeId) return;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("email").eq("id", assigneeId).single();
  await sendMail(data?.email, `Nuovo ordine di lavoro ${number}: ${title}`, `Ti è stato assegnato l'ordine di lavoro ${number}: ${title}.`, `/odl/${id}`);
}

export async function createWorkOrder(_prev: WoFormState, fd: FormData): Promise<WoFormState> {
  const me = await requireRole("responsabile");
  const nodeId = str(fd, "node_id");
  const title = str(fd, "title").slice(0, 200);
  const priority = str(fd, "priority") || "media";
  const assignedTo = str(fd, "assigned_to") || null;
  const dueDate = str(fd, "due_date") || null;
  const requestId = str(fd, "request_id") || null;
  if (!nodeId) return { error: "Scegli l'asset o l'ubicazione." };
  if (!title) return { error: "Scrivi un titolo." };
  if (!WO_PRIORITY.includes(priority as never)) return { error: "Priorità non valida." };
  if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return { error: "Data non valida." };

  const supabase = await createClient();
  const { data: wo, error } = await supabase
    .from("work_orders")
    .insert({
      node_id: nodeId,
      title,
      description: str(fd, "description").slice(0, 4000) || null,
      type: str(fd, "type") === "preventiva" ? "preventiva" : "correttiva",
      priority,
      due_date: dueDate,
      assigned_to: assignedTo,
      status: assignedTo ? "assegnato" : "aperto",
      created_by: me.id,
    })
    .select("id, number")
    .single();
  if (error) return { error: error.message };

  const tasks = parseChecklist(str(fd, "checklist"));
  if (tasks.length) await supabase.from("work_order_tasks").insert(tasks.map((t) => ({ ...t, work_order_id: wo.id })));
  if (requestId) {
    await supabase.from("requests").update({ status: "approvata", work_order_id: wo.id }).eq("id", requestId).eq("status", "nuova");
  }
  await notifyAssignee(assignedTo, wo.number, title, wo.id);
  revalidatePath("/odl");
  revalidatePath("/segnalazioni");
  redirect(`/odl/${wo.id}`);
}

export async function rejectRequest(fd: FormData) {
  await requireRole("responsabile");
  const id = str(fd, "id");
  const reason = str(fd, "reason").slice(0, 500) || null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("requests")
    .update({ status: "respinta", rejection_reason: reason })
    .eq("id", id)
    .eq("status", "nuova")
    .select("created_by, description")
    .single();
  if (data?.created_by) {
    const { data: p } = await supabase.from("profiles").select("email").eq("id", data.created_by).single();
    await sendMail(p?.email, "Segnalazione non accolta", `La tua segnalazione "${data.description.slice(0, 80)}" non è stata accolta.${reason ? ` Motivo: ${reason}` : ""}`);
  }
  revalidatePath("/segnalazioni");
}

export async function updateAssignment(fd: FormData) {
  await requireRole("responsabile");
  const id = str(fd, "id");
  const assignedTo = str(fd, "assigned_to") || null;
  const priority = str(fd, "priority");
  const dueDate = str(fd, "due_date") || null;
  if (!WO_PRIORITY.includes(priority as never)) return;
  const supabase = await createClient();
  const { data: before } = await supabase.from("work_orders").select("assigned_to, status, number, title").eq("id", id).single();
  if (!before) return;
  const status = before.status === "aperto" && assignedTo ? "assegnato" : before.status === "assegnato" && !assignedTo ? "aperto" : before.status;
  await supabase.from("work_orders").update({ assigned_to: assignedTo, priority, due_date: dueDate, status }).eq("id", id);
  if (assignedTo && assignedTo !== before.assigned_to) await notifyAssignee(assignedTo, before.number, before.title, id);
  revalidatePath(`/odl/${id}`);
  revalidatePath("/odl");
}

const TECH_TRANSITIONS: Partial<Record<WoStatus, WoStatus[]>> = {
  assegnato: ["in_lavorazione"],
  in_lavorazione: ["attesa_ricambi", "completato"],
  attesa_ricambi: ["in_lavorazione", "completato"],
};

export async function setStatus(fd: FormData) {
  const me = await requireRole("responsabile", "tecnico");
  const id = str(fd, "id");
  const to = str(fd, "status") as WoStatus;
  if (!WO_STATUS.includes(to)) return;
  const supabase = await createClient();
  const { data: wo } = await supabase.from("work_orders").select("id, number, title, status, assigned_to").eq("id", id).single();
  if (!wo) return;
  if (me.role === "tecnico" && !(wo.assigned_to === me.id && TECH_TRANSITIONS[wo.status as WoStatus]?.includes(to))) return;

  const patch: Record<string, unknown> = { status: to };
  if (to === "completato") {
    patch.completed_at = new Date().toISOString();
    const dt = str(fd, "downtime_minutes");
    if (dt) patch.downtime_minutes = Math.max(0, Math.min(100000, Math.round(Number(dt)) || 0));
  }
  if (to === "chiuso") patch.closed_at = new Date().toISOString();
  if (me.role === "responsabile" && wo.status === "chiuso" && to !== "chiuso") patch.closed_at = null;
  const { error } = await supabase.from("work_orders").update(patch).eq("id", id);
  if (error) redirect(`/odl/${id}?errore=stato`);

  if (to === "completato") {
    const { data: resp } = await supabase.from("profiles").select("email").eq("role", "responsabile").eq("active", true);
    for (const r of resp ?? []) await sendMail(r.email, `OdL ${wo.number} completato: ${wo.title}`, `${me.full_name || me.email} ha completato l'ordine di lavoro ${wo.number}. Verificalo e chiudilo.`, `/odl/${id}`);
  }
  if (to === "chiuso") {
    const { data: reqs } = await supabase.from("requests").update({ status: "chiusa" }).eq("work_order_id", id).select("created_by, description");
    for (const r of reqs ?? []) {
      if (!r.created_by) continue;
      const { data: p } = await supabase.from("profiles").select("email").eq("id", r.created_by).single();
      await sendMail(p?.email, "Segnalazione risolta", `La tua segnalazione "${r.description.slice(0, 80)}" è stata risolta.`);
    }
  }
  revalidatePath(`/odl/${id}`);
  revalidatePath("/odl");
  revalidatePath("/");
}

export async function saveTask(fd: FormData) {
  await requireRole("responsabile", "tecnico");
  const id = str(fd, "task_id");
  const woId = str(fd, "work_order_id");
  const kind = str(fd, "answer_type");
  const raw = str(fd, "value");
  const patch: Record<string, unknown> = {};
  if (kind === "numero") {
    const n = raw === "" ? null : Number(raw.replace(",", "."));
    if (n !== null && !Number.isFinite(n)) return;
    patch.value_num = n;
    patch.done_at = n === null ? null : new Date().toISOString();
  } else {
    const v = raw === "true" ? true : raw === "false" ? false : null;
    patch.value_bool = v;
    patch.done_at = v === null ? null : new Date().toISOString();
  }
  const supabase = await createClient();
  await supabase.from("work_order_tasks").update(patch).eq("id", id).eq("work_order_id", woId);
  revalidatePath(`/odl/${woId}`);
}

export async function addTask(fd: FormData) {
  await requireRole("responsabile");
  const woId = str(fd, "work_order_id");
  const supabase = await createClient();
  const { count } = await supabase.from("work_order_tasks").select("id", { count: "exact", head: true }).eq("work_order_id", woId);
  const tasks = parseChecklist(str(fd, "checklist")).map((t, i) => ({ ...t, position: (count ?? 0) + i + 1, work_order_id: woId }));
  if (tasks.length) await supabase.from("work_order_tasks").insert(tasks);
  revalidatePath(`/odl/${woId}`);
}

export async function addTime(fd: FormData) {
  const me = await requireRole("responsabile", "tecnico");
  const woId = str(fd, "work_order_id");
  const hours = Number(str(fd, "hours").replace(",", "."));
  if (!Number.isFinite(hours) || hours <= 0 || hours > 24) redirect(`/odl/${woId}?errore=ore`);
  const supabase = await createClient();
  await supabase.from("time_entries").insert({
    work_order_id: woId,
    technician_id: me.id,
    hours: Math.round(hours * 4) / 4,
    work_date: str(fd, "work_date") || new Date().toISOString().slice(0, 10),
    notes: str(fd, "notes").slice(0, 500) || null,
  });
  revalidatePath(`/odl/${woId}`);
}

export async function deleteTime(fd: FormData) {
  await requireRole("responsabile", "tecnico");
  const woId = str(fd, "work_order_id");
  const supabase = await createClient();
  await supabase.from("time_entries").delete().eq("id", str(fd, "id"));
  revalidatePath(`/odl/${woId}`);
}

export async function addComment(fd: FormData) {
  const me = await requireRole("responsabile", "tecnico");
  const woId = str(fd, "work_order_id");
  const body = str(fd, "body").slice(0, 4000);
  if (!body) return;
  const supabase = await createClient();
  await supabase.from("comments").insert({ work_order_id: woId, author_id: me.id, body });
  revalidatePath(`/odl/${woId}`);
}

export async function uploadWoPhoto(fd: FormData) {
  const me = await requireRole("responsabile", "tecnico");
  const woId = str(fd, "work_order_id");
  const files = fd.getAll("file").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 10);
  const supabase = await createClient();
  for (const file of files) {
    if (file.size > 15 * 1024 * 1024) redirect(`/odl/${woId}?errore=dimensione`);
    const safe = file.name.replace(/[^\w.\-]+/g, "_").slice(-120) || "foto.jpg";
    const path = `work_orders/${woId}/${crypto.randomUUID()}-${safe}`;
    const up = await supabase.storage.from("files").upload(path, file, { contentType: file.type || undefined });
    if (up.error) redirect(`/odl/${woId}?errore=upload`);
    await supabase.from("attachments").insert({
      work_order_id: woId,
      file_name: file.name,
      storage_path: path,
      mime_type: file.type || null,
      size_bytes: file.size,
      uploaded_by: me.id,
    });
  }
  revalidatePath(`/odl/${woId}`);
}
