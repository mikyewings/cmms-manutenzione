"use server";

import { createClient } from "@/lib/supabase/server";

export type ReportState = { error?: string; done?: boolean } | null;

export async function submitReport(_prev: ReportState, formData: FormData): Promise<ReportState> {
  const token = String(formData.get("token") ?? "");
  const description = String(formData.get("description") ?? "").trim();
  const urgency = String(formData.get("urgency") ?? "media");
  if (description.length < 5) return { error: "Descrivi il problema in almeno qualche parola." };
  if (!["bassa", "media", "alta"].includes(urgency)) return { error: "Urgenza non valida." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_public_request", {
    p_token: token,
    p_description: description.slice(0, 4000),
    p_urgency: urgency,
    p_name: String(formData.get("name") ?? "").trim().slice(0, 200) || null,
    p_contact: String(formData.get("contact") ?? "").trim().slice(0, 200) || null,
  });
  if (error) return { error: "Invio non riuscito. Riprova o avvisa il responsabile." };
  return { done: true };
}
