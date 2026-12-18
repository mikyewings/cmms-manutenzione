"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export type UserFormState = { error?: string; ok?: string } | null;

export async function createUser(_prev: UserFormState, formData: FormData): Promise<UserFormState> {
  await requireRole("responsabile");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const fullName = String(formData.get("full_name") ?? "").trim();
  const role = String(formData.get("role") ?? "tecnico");
  const password = String(formData.get("password") ?? "");
  if (!email.includes("@")) return { error: "Email non valida." };
  if (password.length < 10) return { error: "La password provvisoria deve avere almeno 10 caratteri." };
  if (!["responsabile", "tecnico", "richiedente"].includes(role)) return { error: "Ruolo non valido." };

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error) return { error: error.message.includes("already") ? "Esiste già un utente con questa email." : error.message };
  // Il trigger crea il profilo come richiedente: il ruolo lo imposta il responsabile.
  const supabase = await createClient();
  await supabase.from("profiles").update({ role, full_name: fullName }).eq("id", data.user.id);
  revalidatePath("/utenti");
  return { ok: `Utente creato. Comunica a ${fullName || email} email e password provvisoria.` };
}

export async function updateUser(formData: FormData) {
  const me = await requireRole("responsabile");
  const id = String(formData.get("id"));
  const role = String(formData.get("role"));
  const active = formData.get("active") === "on";
  if (id === me.id) return; // evita di togliersi i permessi da soli
  if (!["responsabile", "tecnico", "richiedente"].includes(role)) return;
  const supabase = await createClient();
  await supabase.from("profiles").update({ role, active }).eq("id", id);
  revalidatePath("/utenti");
}
