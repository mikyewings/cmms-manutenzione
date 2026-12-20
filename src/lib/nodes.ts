import { createClient } from "@/lib/supabase/server";
import type { NodeRow } from "./labels";
import { pathOf } from "./tree";

export async function loadAllNodes(): Promise<NodeRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("nodes").select("*").order("code").limit(10000);
  if (error) throw new Error(error.message);
  return (data ?? []) as NodeRow[];
}

/** Opzioni per scegliere il padre: solo livelli che possono contenere altro. */
export function parentOptions(rows: NodeRow[]) {
  return rows
    .filter((r) => r.type !== "componente")
    .map((r) => ({
      id: r.id,
      label: [...pathOf(rows, r.id).map((p) => p.code), r.code].join(" > ") + " · " + r.name,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, "it", { numeric: true }));
}

/** Tutti gli elementi dell'albero con il percorso, per scegliere dove intervenire. */
export function nodeOptions(rows: NodeRow[]) {
  return rows
    .map((r) => ({ id: r.id, label: [...pathOf(rows, r.id).map((p) => p.code), r.code].join(" > ") + " · " + r.name }))
    .sort((a, b) => a.label.localeCompare(b.label, "it", { numeric: true }));
}
