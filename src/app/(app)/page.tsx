import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, PageTitle } from "@/components/ui";

export default async function Home() {
  const me = await requireRole();
  const supabase = await createClient();
  const { count: assets } = await supabase
    .from("nodes")
    .select("id", { count: "exact", head: true })
    .in("type", ["asset", "componente"]);
  return (
    <>
      <PageTitle>Ciao {me.full_name || me.email}</PageTitle>
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <p className="text-sm text-slate-500">Asset registrati</p>
          <p className="text-3xl font-semibold">{assets ?? 0}</p>
          <Link href="/asset" className="mt-2 inline-block text-sm text-blue-700">Vai all&apos;anagrafica</Link>
        </Card>
        <Card>
          <p className="text-sm text-slate-500">Ordini di lavoro e segnalazioni</p>
          <p className="mt-1 text-sm text-slate-600">In arrivo con il passo 3 del piano.</p>
        </Card>
      </div>
    </>
  );
}
