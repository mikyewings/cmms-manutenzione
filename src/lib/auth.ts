import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "responsabile" | "tecnico" | "richiedente";
export type Profile = { id: string; full_name: string; email: string; role: Role; active: boolean };

export async function getProfile(): Promise<Profile | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, active")
    .eq("id", user.id)
    .single();
  return (data as Profile) ?? null;
}

/** Da chiamare all'inizio di ogni pagina e Server Action protetta. */
export async function requireRole(...roles: Role[]): Promise<Profile> {
  const profile = await getProfile();
  if (!profile || !profile.active) redirect("/login");
  if (roles.length && !roles.includes(profile.role)) redirect("/");
  return profile;
}
