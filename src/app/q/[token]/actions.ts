"use server";

import { createAdminClient, createClient } from "@/lib/supabase/server";
import { sendMail } from "@/lib/mail";

export type ReportState = { error?: string; done?: boolean } | null;

export async function submitReport(_prev: ReportState, formData: FormData): Promise<ReportState> {
  const token = String(formData.get("token") ?? "");
  const description = String(formData.get("description") ?? "").trim();
  const urgency = String(formData.get("urgency") ?? "media");
  if (description.length < 5) return { error: "Descrivi il problema in almeno qualche parola." };
  if (!["bassa", "media", "alta"].includes(urgency)) return { error: "Urgenza non valida." };
  const supabase = await createClient();
  const photos = formData
    .getAll("photo")
    .filter((f): f is File => f instanceof File && f.size > 0)
    .slice(0, 3);
  if (photos.some((f) => !f.type.startsWith("image/") || f.size > 10 * 1024 * 1024))
    return { error: "Allega solo foto, al massimo 10 MB ciascuna." };
  const { data: requestId, error } = await supabase.rpc("submit_public_request", {
    p_token: token,
    p_description: description.slice(0, 4000),
    p_urgency: urgency,
    p_name: String(formData.get("name") ?? "").trim().slice(0, 200) || null,
    p_contact: String(formData.get("contact") ?? "").trim().slice(0, 200) || null,
  });
  if (error) return { error: "Invio non riuscito. Riprova o avvisa il responsabile." };

  // Le foto si caricano lato server con la chiave di servizio: chi segnala può non avere un account.
  // La segnalazione esiste già (creata dalla funzione che verifica il QR), quindi l'id è affidabile.
  if (photos.length && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const admin = createAdminClient();
    for (const file of photos) {
      const ext = (file.type.split("/")[1] ?? "jpg").replace(/[^a-z0-9]/g, "").slice(0, 5) || "jpg";
      const path = `requests/${requestId}/${crypto.randomUUID()}.${ext}`;
      const up = await admin.storage.from("files").upload(path, file, { contentType: file.type });
      if (!up.error)
        await admin.from("attachments").insert({ request_id: requestId, file_name: `foto.${ext}`, storage_path: path, mime_type: file.type, size_bytes: file.size });
    }
  }

  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const admin = createAdminClient();
    const { data: resp } = await admin.from("profiles").select("email").eq("role", "responsabile").eq("active", true);
    for (const r of resp ?? [])
      await sendMail(r.email, `Nuova segnalazione (${urgency})`, description.slice(0, 500), "/segnalazioni");
  }
  return { done: true };
}
