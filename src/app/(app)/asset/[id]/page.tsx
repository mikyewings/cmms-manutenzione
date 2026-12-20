import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadAllNodes, parentOptions } from "@/lib/nodes";
import { pathOf } from "@/lib/tree";
import { NODE_TYPE_LABEL, siteUrl } from "@/lib/labels";
import { Button, Card, Notice, PageTitle } from "@/components/ui";
import { NodeForm } from "../node-form";
import { ConfirmButton } from "@/components/confirm-button";
import { DUE_LABEL, DUE_STYLE, dueState, frequencyLabel, type ScheduleRow } from "@/lib/plans";
import { formatDate } from "@/lib/wo";
import { deleteAttachment, deleteNode, uploadAttachment } from "../actions";

const ERRORS: Record<string, string> = {
  figli: "Non puoi eliminare un elemento che ne contiene altri. Sposta o elimina prima quelli sotto.",
  collegato: "Non puoi eliminarlo: è collegato a ordini di lavoro o segnalazioni.",
  dimensione: "Il file supera i 15 MB.",
  upload: "Caricamento non riuscito, riprova.",
};

export default async function NodePage({ params, searchParams }: PageProps<"/asset/[id]">) {
  const me = await requireRole("responsabile", "tecnico");
  const { id } = await params;
  const { errore } = await searchParams;
  const rows = await loadAllNodes();
  const node = rows.find((r) => r.id === id);
  if (!node) notFound();

  const supabase = await createClient();
  const [{ data: attachments }, { data: planRows }] = await Promise.all([
    supabase
      .from("attachments")
      .select("id, file_name, storage_path, size_bytes, created_at")
      .eq("node_id", id)
      .order("created_at", { ascending: false }),
    // i tecnici leggono i piani (RLS: staff); la vista non esiste finché non si esegue la migrazione 0003
    supabase.from("plan_schedule").select("*").eq("node_id", id).eq("active", true).order("due_on"),
  ]);
  const plans = (planRows ?? []) as ScheduleRow[];
  const signed = attachments?.length
    ? (await supabase.storage.from("files").createSignedUrls(attachments.map((a) => a.storage_path), 3600)).data ?? []
    : [];

  const qrUrl = `${siteUrl()}/q/${node.qr_token}`;
  const qrSvg = await QRCode.toString(qrUrl, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  const path = pathOf(rows, id);
  const children = rows.filter((r) => r.parent_id === id);
  const isResp = me.role === "responsabile";

  return (
    <>
      <nav className="mb-2 text-sm text-slate-500">
        <Link href="/asset" className="hover:underline">Asset</Link>
        {path.map((p) => (
          <span key={p.id}>
            {" > "}
            <Link href={`/asset/${p.id}`} className="hover:underline">{p.name}</Link>
          </span>
        ))}
      </nav>
      <PageTitle
        actions={
          isResp && (
            <>
              <Link href={`/odl/nuovo?asset=${id}`} className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white">
                Nuovo ordine di lavoro
              </Link>
              <Link href={`/asset/nuovo?padre=${id}`} className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm">
                Aggiungi elemento qui dentro
              </Link>
            </>
          )
        }
      >
        <span className="font-mono text-base text-slate-500">{node.code}</span> {node.name}
        <span className="ml-2 text-sm font-normal text-slate-500">{NODE_TYPE_LABEL[node.type]}</span>
      </PageTitle>
      {typeof errore === "string" && ERRORS[errore] && <div className="mb-4"><Notice kind="error">{ERRORS[errore]}</Notice></div>}

      <div className="grid gap-4 lg:grid-cols-[1fr_240px]">
        <Card>
          <NodeForm node={node} parents={parentOptions(rows)} readOnly={!isResp} />
        </Card>
        <div className="flex flex-col gap-4">
          <Card className="text-center">
            <div className="mx-auto w-40" dangerouslySetInnerHTML={{ __html: qrSvg }} />
            <p className="mt-2 break-all text-xs text-slate-500">{qrUrl}</p>
            <a href={`/asset/etichette?radice=${id}`} className="mt-3 inline-block text-sm text-blue-700">
              Stampa etichetta{children.length ? " (con elementi interni)" : ""}
            </a>
          </Card>
          {children.length > 0 && (
            <Card>
              <h2 className="mb-2 text-sm font-semibold">Contiene</h2>
              <ul className="text-sm">
                {children.map((c) => (
                  <li key={c.id}>
                    <Link href={`/asset/${c.id}`} className="hover:underline">
                      <span className="font-mono text-xs text-slate-500">{c.code}</span> {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>

      <Card className="mt-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Manutenzione programmata</h2>
          {isResp && (
            <Link href={`/scadenzario/nuovo?asset=${id}`} className="inline-flex min-h-11 items-center text-sm text-blue-700 hover:underline">
              Aggiungi piano
            </Link>
          )}
        </div>
        {plans.length ? (
          <ul className="divide-y divide-slate-100 text-sm">
            {plans.map((p) => {
              const st = dueState(p);
              const inner = (
                <>
                  <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${DUE_STYLE[st]}`}>{DUE_LABEL[st]}</span>
                  <span className="font-medium">{p.name}</span>
                  <span className="text-slate-500">{frequencyLabel(p.freq_unit, p.freq_interval)}</span>
                  <span className="ml-auto">scadenza {formatDate(p.due_on)}</span>
                </>
              );
              return (
                <li key={p.id}>
                  {isResp ? (
                    <Link href={`/scadenzario/${p.id}`} className="flex min-h-11 flex-wrap items-center gap-2 py-1.5 hover:underline">{inner}</Link>
                  ) : (
                    <div className="flex min-h-11 flex-wrap items-center gap-2 py-1.5">{inner}</div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">Nessun piano di manutenzione su questo elemento.</p>
        )}
      </Card>

      <Card className="mt-4">
        <h2 className="mb-3 font-semibold">Documenti e foto</h2>
        {attachments?.length ? (
          <ul className="mb-4 divide-y divide-slate-100 text-sm">
            {attachments.map((a, i) => (
              <li key={a.id} className="flex items-center justify-between gap-2 py-2">
                <a href={signed[i]?.signedUrl ?? "#"} target="_blank" rel="noreferrer" className="text-blue-700 hover:underline">
                  {a.file_name}
                </a>
                <span className="flex items-center gap-3 text-xs text-slate-500">
                  {a.size_bytes ? `${Math.max(1, Math.round(a.size_bytes / 1024))} KB` : ""}
                  {isResp && (
                    <form action={deleteAttachment}>
                      <input type="hidden" name="id" value={a.id} />
                      <input type="hidden" name="node_id" value={id} />
                      <button className="text-red-600 hover:underline">Elimina</button>
                    </form>
                  )}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-4 text-sm text-slate-500">Nessun documento caricato.</p>
        )}
        <form action={uploadAttachment} className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="node_id" value={id} />
          <input type="file" name="file" required accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.dwg" className="text-sm" />
          <Button variant="secondary">Carica</Button>
        </form>
      </Card>

      {isResp && (
        <form action={deleteNode} className="mt-6">
          <input type="hidden" name="id" value={id} />
          <ConfirmButton variant="danger" message="Eliminare definitivamente questo elemento?">Elimina elemento</ConfirmButton>
        </form>
      )}
    </>
  );
}
