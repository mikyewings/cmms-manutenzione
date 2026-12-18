"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { orderByParent, parseWorkbook } from "@/lib/excel-import";

export type ImportState = {
  errors: string[];
  summary?: { total: number; nuovi: number; aggiornati: number };
  applied?: boolean;
} | null;

export async function importAssets(_prev: ImportState, formData: FormData): Promise<ImportState> {
  await requireRole("responsabile");
  const file = formData.get("file");
  const apply = formData.get("mode") === "importa";
  if (!(file instanceof File) || file.size === 0) return { errors: ["Seleziona un file .xlsx."] };
  if (file.size > 10 * 1024 * 1024) return { errors: ["Il file supera i 10 MB."] };

  let parsed;
  try {
    parsed = await parseWorkbook(await file.arrayBuffer());
  } catch {
    return { errors: ["Il file non è un Excel .xlsx leggibile. Se è .xls o .csv, salvalo come .xlsx."] };
  }
  if (parsed.errors.length) return { errors: parsed.errors };
  if (!parsed.rows.length) return { errors: ["Nessuna riga da importare."] };

  const supabase = await createClient();
  const { data: existing, error } = await supabase.from("nodes").select("id, code").limit(10000);
  if (error) return { errors: [error.message] };
  const idByCode = new Map((existing ?? []).map((n) => [n.code.toUpperCase(), n.id as string]));
  const { ordered, errors } = orderByParent(parsed.rows, new Set(idByCode.keys()));
  if (errors.length) return { errors };

  const aggiornati = ordered.filter((r) => idByCode.has(r.code.toUpperCase())).length;
  const summary = { total: ordered.length, nuovi: ordered.length - aggiornati, aggiornati };
  if (!apply) return { errors: [], summary };

  for (const r of ordered) {
    const { line, parent_code, ...fields } = r;
    const values = { ...fields, parent_id: parent_code ? idByCode.get(parent_code.toUpperCase())! : null };
    const existingId = idByCode.get(r.code.toUpperCase());
    const res = existingId
      ? await supabase.from("nodes").update(values).eq("id", existingId).select("id").single()
      : await supabase.from("nodes").insert(values).select("id").single();
    if (res.error) {
      revalidatePath("/asset");
      return { errors: [`Riga ${line}: ${res.error.message}. Le righe precedenti sono state importate.`], summary };
    }
    idByCode.set(r.code.toUpperCase(), res.data.id);
  }
  revalidatePath("/asset");
  return { errors: [], summary, applied: true };
}
