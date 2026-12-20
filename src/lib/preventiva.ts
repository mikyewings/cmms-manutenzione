import { createClient } from "@/lib/supabase/server";

/**
 * Genera gli OdL preventivi in scadenza. Lo fa già pg_cron ogni notte; richiamarlo quando il
 * responsabile apre la Home o lo Scadenzario copre il caso in cui pg_cron non sia attivo.
 * Non crea doppioni. Le email ai tecnici partono dall'avviso giornaliero (api/cron/preventiva).
 * Da usare solo dopo requireRole("responsabile").
 */
export async function runPreventiveGeneration() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("generate_preventive_work_orders");
  if (error) return 0; // migrazione 0003 non ancora eseguita: le pagine restano utilizzabili
  return (data as unknown[] | null)?.length ?? 0;
}
