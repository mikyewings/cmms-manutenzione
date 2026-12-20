import Link from "next/link";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, PageTitle } from "@/components/ui";
import { OPEN_STATUSES } from "@/lib/wo";

function Stat({ label, value, href, alert }: { label: string; value: number; href: string; alert?: boolean }) {
  return (
    <Link href={href} className={`rounded-xl border bg-white p-4 shadow-sm hover:border-blue-300 ${alert && value ? "border-red-200" : "border-slate-200"}`}>
      <p className={`text-sm ${alert && value ? "text-red-700" : "text-slate-500"}`}>{label}</p>
      <p className={`text-3xl font-semibold ${alert && value ? "text-red-700" : ""}`}>{value}</p>
    </Link>
  );
}

export default async function Home() {
  const me = await requireRole();
  if (me.role === "tecnico") redirect("/odl");
  if (me.role === "richiedente")
    return (
      <>
        <PageTitle>Ciao {me.full_name || me.email}</PageTitle>
        <Card>
          <p className="text-sm text-slate-700">Per segnalare un guasto inquadra con il telefono il QR Code applicato sulla macchina o sull&apos;impianto.</p>
        </Card>
      </>
    );

  const supabase = await createClient();
  const today = new Date().toISOString().slice(0, 10);
  const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const [nuove, aperti, scaduti, daChiudere, assets] = await Promise.all([
    count(supabase.from("requests").select("id", { count: "exact", head: true }).eq("status", "nuova")),
    count(supabase.from("work_orders").select("id", { count: "exact", head: true }).in("status", OPEN_STATUSES)),
    count(supabase.from("work_orders").select("id", { count: "exact", head: true }).in("status", OPEN_STATUSES).lt("due_date", today)),
    count(supabase.from("work_orders").select("id", { count: "exact", head: true }).eq("status", "completato")),
    count(supabase.from("nodes").select("id", { count: "exact", head: true }).in("type", ["asset", "componente"])),
  ]);
  return (
    <>
      <PageTitle>Ciao {me.full_name || me.email}</PageTitle>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Segnalazioni da valutare" value={nuove} href="/segnalazioni" alert />
        <Stat label="OdL aperti" value={aperti} href="/odl" />
        <Stat label="OdL scaduti" value={scaduti} href="/odl" alert />
        <Stat label="Completati da verificare" value={daChiudere} href="/odl?vista=chiusi" />
        <Stat label="Asset registrati" value={assets} href="/asset" />
      </div>
    </>
  );
}
