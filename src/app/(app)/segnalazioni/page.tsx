import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Button, Card, Input, PageTitle } from "@/components/ui";
import { URGENCY_LABEL, URGENCY_STYLE } from "@/lib/wo";
import { rejectRequest } from "../odl/actions";

type Req = {
  id: string;
  description: string;
  urgency: keyof typeof URGENCY_LABEL;
  status: string;
  reporter_name: string | null;
  reporter_contact: string | null;
  created_at: string;
  rejection_reason: string | null;
  work_order_id: string | null;
  nodes: { id: string; code: string; name: string } | null;
  attachments: { id: string; storage_path: string; file_name: string }[];
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });

export default async function RequestsPage() {
  await requireRole("responsabile");
  const supabase = await createClient();
  const select = "id, description, urgency, status, reporter_name, reporter_contact, created_at, rejection_reason, work_order_id, nodes(id, code, name), attachments(id, storage_path, file_name)";
  const [{ data: nuove }, { data: recenti }] = await Promise.all([
    supabase.from("requests").select(select).eq("status", "nuova").order("created_at", { ascending: false }),
    supabase.from("requests").select(select).neq("status", "nuova").order("created_at", { ascending: false }).limit(20),
  ]);
  const pending = (nuove ?? []) as unknown as Req[];
  const done = (recenti ?? []) as unknown as Req[];
  const paths = pending.flatMap((r) => r.attachments.map((a) => a.storage_path));
  const signed = paths.length ? (await supabase.storage.from("files").createSignedUrls(paths, 3600)).data ?? [] : [];
  const urlOf = (p: string) => signed.find((s) => s.path === p)?.signedUrl ?? undefined;

  return (
    <>
      <PageTitle>Segnalazioni</PageTitle>
      <Card className="mb-4">
        <h2 className="mb-2 font-semibold">Da valutare ({pending.length})</h2>
        {pending.length === 0 && <p className="text-sm text-slate-500">Nessuna segnalazione in attesa.</p>}
        <ul className="divide-y divide-slate-100">
          {pending.map((r) => (
            <li key={r.id} className="flex flex-col gap-3 py-4">
              <div className="flex flex-wrap items-start gap-3">
                <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${URGENCY_STYLE[r.urgency]}`}>{URGENCY_LABEL[r.urgency]}</span>
                <div className="min-w-0 flex-1">
                  <p className="whitespace-pre-line font-medium">{r.description}</p>
                  <p className="text-sm text-slate-500">
                    {r.nodes && <Link href={`/asset/${r.nodes.id}`} className="hover:underline">{r.nodes.name}</Link>} ·{" "}
                    {r.reporter_name || "anonimo"}{r.reporter_contact ? ` (${r.reporter_contact})` : ""} · {when(r.created_at)}
                  </p>
                </div>
              </div>
              {r.attachments.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {r.attachments.map((a) => (
                    <a key={a.id} href={urlOf(a.storage_path)} target="_blank" rel="noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element -- URL firmato temporaneo */}
                      <img src={urlOf(a.storage_path)} alt={a.file_name} className="h-20 w-20 rounded-lg object-cover" />
                    </a>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/odl/nuovo?segnalazione=${r.id}`} className="inline-flex min-h-11 items-center rounded-lg bg-blue-700 px-4 text-sm font-medium text-white">
                  Crea OdL e assegna
                </Link>
                <form action={rejectRequest} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="id" value={r.id} />
                  <Input name="reason" placeholder="Motivo (facoltativo)" className="w-56" />
                  <Button variant="secondary">Respingi</Button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">Ultime gestite</h2>
        <ul className="divide-y divide-slate-100 text-sm">
          {done.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="min-w-0 flex-1 truncate">{r.description}</span>
              <span className="text-slate-500">
                {r.status === "respinta" ? `Respinta${r.rejection_reason ? `: ${r.rejection_reason}` : ""}` : r.status === "chiusa" ? "Risolta" : "In lavorazione"}
                {r.work_order_id && <> · <Link href={`/odl/${r.work_order_id}`} className="text-blue-700 hover:underline">OdL</Link></>}
              </span>
            </li>
          ))}
          {done.length === 0 && <li className="py-2 text-slate-500">Ancora nessuna.</li>}
        </ul>
      </Card>
    </>
  );
}
