"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { NODE_TYPES } from "@/lib/labels";

const empty = (v: unknown) => (v === "" || v === null ? undefined : v);

const nodeSchema = z.object({
  parent_id: z.preprocess(empty, z.string().uuid().optional()),
  type: z.enum(NODE_TYPES),
  code: z.string().trim().min(1, "Codice obbligatorio").max(50),
  name: z.string().trim().min(1, "Nome obbligatorio").max(200),
  serial_number: z.preprocess(empty, z.string().trim().max(100).optional()),
  model: z.preprocess(empty, z.string().trim().max(100).optional()),
  manufacturer: z.preprocess(empty, z.string().trim().max(100).optional()),
  year_built: z.preprocess(empty, z.coerce.number().int().min(1900).max(2100).optional()),
  installed_on: z.preprocess(empty, z.string().date().optional()),
  warranty_until: z.preprocess(empty, z.string().date().optional()),
  criticality: z.preprocess(empty, z.enum(["A", "B", "C"]).optional()),
  notes: z.preprocess(empty, z.string().max(4000).optional()),
});

export type FormState = { error?: string; ok?: string } | null;

export async function saveNode(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("responsabile");
  const id = String(formData.get("id") ?? "");
  const parsed = nodeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dati non validi" };
  if (id && parsed.data.parent_id === id) return { error: "Un nodo non può essere padre di se stesso." };

  const values = {
    ...parsed.data,
    parent_id: parsed.data.parent_id ?? null,
    serial_number: parsed.data.serial_number ?? null,
    model: parsed.data.model ?? null,
    manufacturer: parsed.data.manufacturer ?? null,
    year_built: parsed.data.year_built ?? null,
    installed_on: parsed.data.installed_on ?? null,
    warranty_until: parsed.data.warranty_until ?? null,
    criticality: parsed.data.criticality ?? null,
    notes: parsed.data.notes ?? null,
  };
  const supabase = await createClient();
  const res = id
    ? await supabase.from("nodes").update(values).eq("id", id).select("id").single()
    : await supabase.from("nodes").insert(values).select("id").single();
  if (res.error) {
    if (res.error.code === "23505") return { error: "Esiste già un elemento con questo codice." };
    return { error: res.error.message };
  }
  revalidatePath("/asset");
  if (!id) redirect(`/asset/${res.data.id}`);
  revalidatePath(`/asset/${id}`);
  return { ok: "Salvato." };
}

export async function deleteNode(formData: FormData) {
  await requireRole("responsabile");
  const id = String(formData.get("id"));
  const supabase = await createClient();
  const { count } = await supabase.from("nodes").select("id", { count: "exact", head: true }).eq("parent_id", id);
  if (count) redirect(`/asset/${id}?errore=figli`);
  const { error } = await supabase.from("nodes").delete().eq("id", id);
  if (error) redirect(`/asset/${id}?errore=collegato`);
  revalidatePath("/asset");
  redirect("/asset");
}

export async function uploadAttachment(formData: FormData) {
  const me = await requireRole("responsabile", "tecnico");
  const nodeId = String(formData.get("node_id"));
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) redirect(`/asset/${nodeId}`);
  if (file.size > 15 * 1024 * 1024) redirect(`/asset/${nodeId}?errore=dimensione`);
  const supabase = await createClient();
  const safeName = file.name.replace(/[^\w.\-]+/g, "_").slice(-120);
  const path = `nodes/${nodeId}/${crypto.randomUUID()}-${safeName}`;
  const up = await supabase.storage.from("files").upload(path, file, { contentType: file.type || undefined });
  if (up.error) redirect(`/asset/${nodeId}?errore=upload`);
  await supabase.from("attachments").insert({
    node_id: nodeId,
    file_name: file.name,
    storage_path: path,
    mime_type: file.type || null,
    size_bytes: file.size,
    uploaded_by: me.id,
  });
  revalidatePath(`/asset/${nodeId}`);
  redirect(`/asset/${nodeId}`);
}

export async function deleteAttachment(formData: FormData) {
  await requireRole("responsabile");
  const id = String(formData.get("id"));
  const nodeId = String(formData.get("node_id"));
  const supabase = await createClient();
  const { data } = await supabase.from("attachments").select("storage_path").eq("id", id).single();
  if (data) {
    await supabase.storage.from("files").remove([data.storage_path]);
    await supabase.from("attachments").delete().eq("id", id);
  }
  revalidatePath(`/asset/${nodeId}`);
  redirect(`/asset/${nodeId}`);
}
