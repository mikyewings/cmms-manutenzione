import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { Card } from "@/components/ui";
import { ReportForm } from "./report-form";

export default async function QrPage({ params }: PageProps<"/q/[token]">) {
  const { token } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_asset_by_token", { p_token: token });
  const asset = Array.isArray(data) ? data[0] : null;
  const me = await getProfile();

  return (
    <main className="mx-auto w-full max-w-md flex-1 p-4">
      {!asset ? (
        <Card>
          <h1 className="text-lg font-semibold">QR Code non riconosciuto</h1>
          <p className="mt-1 text-sm text-slate-600">L&apos;etichetta potrebbe essere vecchia. Avvisa il responsabile della manutenzione.</p>
        </Card>
      ) : (
        <>
          <Card className="mb-4">
            <p className="font-mono text-xs text-slate-500">{asset.code}</p>
            <h1 className="text-lg font-semibold">{asset.name}</h1>
            {asset.path && <p className="text-sm text-slate-500">{asset.path}</p>}
            {me && me.role !== "richiedente" && (
              <Link href={`/asset/${asset.id}`} className="mt-3 inline-block text-sm text-blue-700 underline">
                Apri scheda tecnica e documenti
              </Link>
            )}
          </Card>
          <Card>
            <h2 className="mb-3 font-semibold">Segnala un guasto</h2>
            <ReportForm token={token} />
          </Card>
        </>
      )}
    </main>
  );
}
