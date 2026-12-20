import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadAssignees, personName } from "@/lib/people";
import { Button, Card, Input, Notice, Select, inputCls } from "@/components/ui";
import { PriorityBadge, StatusBadge } from "@/components/wo-badges";
import { formatDate, isOverdue, type TaskRow, type WoStatus, type WorkOrder } from "@/lib/wo";
import { addComment, addTask, addTime, deleteTime, saveTask, setStatus, updateAssignment, uploadWoPhoto } from "../actions";

const ERRORS: Record<string, string> = {
  ore: "Inserisci un numero di ore tra 0,25 e 24.",
  dimensione: "Una foto supera i 15 MB.",
  upload: "Caricamento non riuscito, riprova.",
  stato: "Cambio di stato non consentito.",
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });

function StatusButton({ id, to, label, variant = "secondary" }: { id: string; to: WoStatus; label: string; variant?: "primary" | "secondary" }) {
  return (
    <form action={setStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={to} />
      <Button variant={variant} className="w-full sm:w-auto">{label}</Button>
    </form>
  );
}

function TaskItem({ t, woId, editable }: { t: TaskRow; woId: string; editable: boolean }) {
  const hidden = (
    <>
      <input type="hidden" name="task_id" value={t.id} />
      <input type="hidden" name="work_order_id" value={woId} />
      <input type="hidden" name="answer_type" value={t.answer_type} />
    </>
  );
  if (t.answer_type === "spunta")
    return (
      <form action={saveTask} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
        {hidden}
        <input type="hidden" name="value" value={t.value_bool ? "" : "true"} />
        <button
          disabled={!editable}
          aria-label={t.value_bool ? `Togli la spunta: ${t.text}` : `Spunta: ${t.text}`}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border-2 ${t.value_bool ? "border-green-700 bg-green-700 text-white" : "border-slate-400 bg-white"}`}
        >
          {t.value_bool && (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>
          )}
        </button>
        <span className="text-sm">{t.text}</span>
      </form>
    );
  if (t.answer_type === "numero")
    return (
      <form action={saveTask} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3">
        {hidden}
        <span className="min-w-0 flex-1 text-sm">{t.text}</span>
        <Input name="value" inputMode="decimal" defaultValue={t.value_num ?? ""} disabled={!editable} className="w-24" aria-label={t.text} />
        {t.unit && <span className="text-sm text-slate-500">{t.unit}</span>}
        {editable && <Button variant="secondary">Salva</Button>}
      </form>
    );
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3">
      <span className="text-sm">{t.text}</span>
      <div className="flex gap-2">
        {([["true", "OK", "text-green-700", "bg-green-700"], ["false", "KO", "text-red-700", "bg-red-700"]] as const).map(([v, label, fg, bg]) => {
          const selected = t.value_bool === (v === "true");
          return (
            <form key={v} action={saveTask} className="flex-1">
              {hidden}
              <input type="hidden" name="value" value={selected ? "" : v} />
              <button disabled={!editable} aria-pressed={selected} className={`min-h-11 w-full rounded-lg border font-semibold ${selected ? `${bg} border-transparent text-white` : `border-slate-300 bg-white ${fg}`}`}>
                {label}
              </button>
            </form>
          );
        })}
      </div>
    </div>
  );
}

export default async function WorkOrderPage({ params, searchParams }: PageProps<"/odl/[id]">) {
  const me = await requireRole("responsabile", "tecnico");
  const { id } = await params;
  const { errore } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.from("work_orders").select("*, nodes(id, code, name)").eq("id", id).single();
  if (!data) notFound();
  const wo = data as WorkOrder & { nodes: { id: string; code: string; name: string } | null };

  const [{ data: tasks }, { data: times }, { data: comments }, { data: photos }, { data: reqs }, people] = await Promise.all([
    supabase.from("work_order_tasks").select("*").eq("work_order_id", id).order("position"),
    supabase.from("time_entries").select("id, hours, work_date, notes, technician_id").eq("work_order_id", id).order("work_date"),
    supabase.from("comments").select("id, body, created_at, author_id").eq("work_order_id", id).order("created_at"),
    supabase.from("attachments").select("id, storage_path, file_name, mime_type").eq("work_order_id", id).order("created_at"),
    supabase.from("requests").select("id, description, reporter_name, reporter_contact, created_at, attachments(id, storage_path, file_name)").eq("work_order_id", id),
    loadAssignees(),
  ]);
  const req = (reqs ?? [])[0] as
    | { id: string; description: string; reporter_name: string | null; reporter_contact: string | null; created_at: string; attachments: { id: string; storage_path: string; file_name: string }[] }
    | undefined;
  const allPaths = [...(photos ?? []).map((p) => p.storage_path), ...(req?.attachments ?? []).map((a) => a.storage_path)];
  const signed = allPaths.length ? (await supabase.storage.from("files").createSignedUrls(allPaths, 3600)).data ?? [] : [];
  const urlOf = (p: string) => signed.find((s) => s.path === p)?.signedUrl ?? undefined;
  const nameOf = (uid: string | null) => personName(people.find((p) => p.id === uid));

  const isResp = me.role === "responsabile";
  const mine = wo.assigned_to === me.id;
  const editable = wo.status !== "chiuso" && (isResp || mine);
  const taskList = (tasks ?? []) as TaskRow[];
  const done = taskList.filter((t) => t.done_at).length;
  const totalHours = (times ?? []).reduce((s, t) => s + Number(t.hours), 0);
  const late = isOverdue(wo);

  return (
    <div className="flex flex-col gap-4 pb-24 sm:pb-4">
      <div>
        <Link href="/odl" className="text-sm text-slate-500 hover:underline">Ordini di lavoro</Link>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500">OdL {wo.number}</span>
          <StatusBadge status={wo.status} />
          <PriorityBadge priority={wo.priority} />
          <span className="font-medium text-slate-600">{wo.type === "preventiva" ? "Preventiva" : "Correttiva"}</span>
        </div>
        <h1 className="mt-1 text-xl font-semibold">{wo.title}</h1>
        <p className="text-sm text-slate-600">
          {wo.nodes && <Link href={`/asset/${wo.nodes.id}`} className="text-blue-700 hover:underline">{wo.nodes.name}</Link>}
          {" · "}Assegnato a {nameOf(wo.assigned_to)}
          {wo.due_date && <span className={late ? "font-semibold text-red-700" : ""}> · scadenza {formatDate(wo.due_date)}</span>}
        </p>
        {wo.description && <p className="mt-2 whitespace-pre-line text-sm">{wo.description}</p>}
      </div>
      {typeof errore === "string" && ERRORS[errore] && <Notice kind="error">{ERRORS[errore]}</Notice>}

      {req && (
        <Card>
          <h2 className="mb-1 text-sm font-semibold">Segnalazione originale</h2>
          <p className="whitespace-pre-line text-sm">{req.description}</p>
          <p className="text-xs text-slate-500">
            {req.reporter_name || "anonimo"}{req.reporter_contact ? ` (${req.reporter_contact})` : ""} · {when(req.created_at)}
          </p>
          {req.attachments.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {req.attachments.map((a) => (
                <a key={a.id} href={urlOf(a.storage_path)} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element -- URL firmato temporaneo */}
                  <img src={urlOf(a.storage_path)} alt={a.file_name} className="h-20 w-20 rounded-lg object-cover" />
                </a>
              ))}
            </div>
          )}
        </Card>
      )}

      {taskList.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-slate-700">Checklist · {done} di {taskList.length}</h2>
          {taskList.map((t) => <TaskItem key={t.id} t={t} woId={id} editable={editable} />)}
        </section>
      )}
      {isResp && wo.status !== "chiuso" && (
        <details className="rounded-xl border border-slate-200 bg-white p-3 text-sm">
          <summary className="cursor-pointer font-medium">Aggiungi voci alla checklist</summary>
          <form action={addTask} className="mt-2 flex flex-col gap-2">
            <input type="hidden" name="work_order_id" value={id} />
            <textarea name="checklist" rows={3} className={`${inputCls} py-2 font-mono text-sm`} placeholder={"Una voce per riga\nPressione [numero bar]\nProva finale [ok/ko]"} />
            <Button variant="secondary" className="w-fit">Aggiungi</Button>
          </form>
        </details>
      )}

      <Card>
        <h2 className="mb-2 text-sm font-semibold">Ore lavorate · {totalHours.toLocaleString("it-IT")} h</h2>
        <ul className="mb-3 divide-y divide-slate-100 text-sm">
          {(times ?? []).map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-2 py-1.5">
              <span>{formatDate(t.work_date)} · {nameOf(t.technician_id)} · {Number(t.hours).toLocaleString("it-IT")} h{t.notes ? ` · ${t.notes}` : ""}</span>
              {editable && (isResp || t.technician_id === me.id) && (
                <form action={deleteTime}>
                  <input type="hidden" name="id" value={t.id} />
                  <input type="hidden" name="work_order_id" value={id} />
                  <button className="min-h-11 px-2 text-red-600 hover:underline">Elimina</button>
                </form>
              )}
            </li>
          ))}
        </ul>
        {editable && (
          <form action={addTime} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="work_order_id" value={id} />
            <Input name="hours" inputMode="decimal" placeholder="Ore, es. 1,5" required className="w-32" aria-label="Ore" />
            <Input name="work_date" type="date" aria-label="Data" className="w-40" />
            <Input name="notes" placeholder="Nota (facoltativa)" aria-label="Nota" className="min-w-40 flex-1" />
            <Button variant="secondary">Aggiungi ore</Button>
          </form>
        )}
      </Card>

      <Card>
        <h2 className="mb-2 text-sm font-semibold">Foto e documenti</h2>
        {(photos ?? []).length > 0 ? (
          <div className="mb-3 flex flex-wrap gap-2">
            {(photos ?? []).map((p) =>
              p.mime_type?.startsWith("image/") ? (
                <a key={p.id} href={urlOf(p.storage_path)} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element -- URL firmato temporaneo */}
                  <img src={urlOf(p.storage_path)} alt={p.file_name} className="h-24 w-24 rounded-lg object-cover" />
                </a>
              ) : (
                <a key={p.id} href={urlOf(p.storage_path)} target="_blank" rel="noreferrer" className="text-sm text-blue-700 underline">{p.file_name}</a>
              ),
            )}
          </div>
        ) : (
          <p className="mb-3 text-sm text-slate-500">Nessuna foto.</p>
        )}
        {editable && (
          <form action={uploadWoPhoto} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="work_order_id" value={id} />
            <input type="file" name="file" accept="image/*,application/pdf" capture="environment" multiple required className="text-sm" />
            <Button variant="secondary">Carica</Button>
          </form>
        )}
      </Card>

      <Card>
        <h2 className="mb-2 text-sm font-semibold">Note</h2>
        <ul className="mb-3 flex flex-col gap-2 text-sm">
          {(comments ?? []).map((c) => (
            <li key={c.id} className="rounded-lg bg-slate-50 p-2">
              <p className="whitespace-pre-line">{c.body}</p>
              <p className="text-xs text-slate-500">{nameOf(c.author_id)} · {when(c.created_at)}</p>
            </li>
          ))}
          {(comments ?? []).length === 0 && <li className="text-slate-500">Nessuna nota.</li>}
        </ul>
        {editable && (
          <form action={addComment} className="flex flex-col gap-2">
            <input type="hidden" name="work_order_id" value={id} />
            <textarea name="body" rows={2} required className={`${inputCls} py-2`} placeholder="Cosa hai trovato, cosa hai fatto, ricambi usati..." />
            <Button variant="secondary" className="w-fit">Aggiungi nota</Button>
          </form>
        )}
      </Card>

      {isResp && wo.status !== "chiuso" && (
        <Card>
          <h2 className="mb-2 text-sm font-semibold">Assegnazione</h2>
          <form action={updateAssignment} className="grid gap-2 sm:grid-cols-4">
            <input type="hidden" name="id" value={id} />
            <Select name="assigned_to" defaultValue={wo.assigned_to ?? ""} aria-label="Tecnico">
              <option value="">Da assegnare</option>
              {people.map((p) => <option key={p.id} value={p.id}>{personName(p)}</option>)}
            </Select>
            <Select name="priority" defaultValue={wo.priority} aria-label="Priorità">
              <option value="bassa">Bassa</option>
              <option value="media">Media</option>
              <option value="alta">Alta</option>
              <option value="urgente">Urgente</option>
            </Select>
            <Input name="due_date" type="date" defaultValue={wo.due_date ?? ""} aria-label="Scadenza" />
            <Button variant="secondary">Salva</Button>
          </form>
        </Card>
      )}

      {/* Azioni principali: in basso sul telefono, sempre a portata di pollice */}
      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white p-3 sm:static sm:rounded-xl sm:border">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
          {mine && wo.status === "assegnato" && <StatusButton id={id} to="in_lavorazione" label="Prendi in carico" variant="primary" />}
          {mine && wo.status === "in_lavorazione" && <StatusButton id={id} to="attesa_ricambi" label="In attesa ricambi" />}
          {mine && wo.status === "attesa_ricambi" && <StatusButton id={id} to="in_lavorazione" label="Riprendi lavoro" />}
          {(mine || isResp) && (wo.status === "in_lavorazione" || wo.status === "attesa_ricambi") && (
            <form action={setStatus} className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="status" value="completato" />
              {wo.type === "correttiva" && <Input name="downtime_minutes" inputMode="numeric" placeholder="Minuti di fermo macchina" aria-label="Minuti di fermo macchina" className="sm:w-56" />}
              <button className="min-h-12 rounded-lg bg-green-700 px-4 font-semibold text-white">Segna come completato</button>
            </form>
          )}
          {isResp && wo.status === "completato" && <StatusButton id={id} to="chiuso" label="Verifica e chiudi" variant="primary" />}
          {isResp && wo.status === "completato" && <StatusButton id={id} to="in_lavorazione" label="Rimanda al tecnico" />}
          {isResp && wo.status === "chiuso" && <StatusButton id={id} to="in_lavorazione" label="Riapri" />}
          {isResp && wo.status === "aperto" && <p className="text-sm text-slate-600">Assegna un tecnico qui sopra per avviare il lavoro.</p>}
          {!mine && !isResp && <p className="text-sm text-slate-600">Ordine assegnato a un altro tecnico.</p>}
          {wo.status === "completato" && !isResp && <p className="text-sm text-slate-600">Completato. In attesa di verifica del responsabile.</p>}
        </div>
      </div>
    </div>
  );
}
