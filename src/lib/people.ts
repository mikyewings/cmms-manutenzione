import { createClient } from "@/lib/supabase/server";

export type Person = { id: string; full_name: string; email: string; role: string };

/** Tecnici e responsabili attivi, per assegnare gli ordini di lavoro. */
export async function loadAssignees(): Promise<Person[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, email, role")
    .in("role", ["tecnico", "responsabile"])
    .eq("active", true)
    .order("full_name");
  return (data ?? []) as Person[];
}

export const personName = (p?: Pick<Person, "full_name" | "email"> | null) => (p ? p.full_name || p.email : "Nessuno");
