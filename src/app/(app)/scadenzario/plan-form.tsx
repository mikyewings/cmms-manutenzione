"use client";

import { useActionState, useState } from "react";
import { savePlan, type PlanFormState } from "./actions";
import { Button, Field, Input, Notice, Select, inputCls } from "@/components/ui";
import { CATEGORIES } from "@/lib/plans";

type Opt = { id: string; label: string };

export type PlanDefaults = {
  id?: string;
  node_id?: string;
  name?: string;
  category?: string | null;
  description?: string | null;
  freq_unit?: string;
  freq_interval?: number;
  basis?: string;
  lead_days?: number;
  next_due?: string;
  is_legal?: boolean;
  legal_reference?: string | null;
  default_assignee?: string | null;
  priority?: string;
  checklist?: string;
  active?: boolean;
};

export function PlanForm({ nodes, people, defaults }: { nodes: Opt[]; people: Opt[]; defaults: PlanDefaults }) {
  const [state, action, pending] = useActionState<PlanFormState, FormData>(savePlan, null);
  const [legal, setLegal] = useState(!!defaults.is_legal);
  const editing = !!defaults.id;
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      {editing && <input type="hidden" name="id" value={defaults.id} />}
      <div className="sm:col-span-2">
        <Field label="Nome del piano">
          <Input name="name" required maxLength={200} defaultValue={defaults.name} placeholder="Es. Controllo periodico estintori" />
        </Field>
      </div>
      <Field label="Asset o ubicazione" hint="Per un gruppo di elementi (es. tutti gli estintori di un reparto) scegli il reparto.">
        <Select name="node_id" required defaultValue={defaults.node_id ?? ""}>
          <option value="" disabled>Scegli...</option>
          {nodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
        </Select>
      </Field>
      <Field label="Categoria">
        <Input name="category" list="plan-categories" maxLength={80} defaultValue={defaults.category ?? ""} placeholder="Es. Antincendio" />
        <datalist id="plan-categories">
          {CATEGORIES.map((c) => <option key={c} value={c} />)}
        </datalist>
      </Field>

      <fieldset className="grid grid-cols-[6rem_1fr] gap-2 sm:col-span-2 sm:grid-cols-[6rem_12rem]">
        <legend className="mb-1 text-sm font-medium text-slate-700">Ogni</legend>
        <Input name="freq_interval" type="number" min={1} max={1000} required defaultValue={defaults.freq_interval ?? 1} aria-label="Intervallo" />
        <Select name="freq_unit" defaultValue={defaults.freq_unit ?? "mesi"} aria-label="Unità">
          <option value="giorni">giorni</option>
          <option value="settimane">settimane</option>
          <option value="mesi">mesi</option>
          <option value="anni">anni</option>
        </Select>
      </fieldset>

      <Field label={editing ? "Prossima scadenza" : "Prima scadenza"} hint="La data entro cui l'intervento va fatto.">
        <Input name="next_due" type="date" required defaultValue={defaults.next_due} />
      </Field>
      <Field label="Crea l'OdL con giorni di anticipo" hint="Es. 15: l'ordine di lavoro compare 15 giorni prima della scadenza.">
        <Input name="lead_days" type="number" min={0} max={365} required defaultValue={defaults.lead_days ?? 7} />
      </Field>
      <Field label="La scadenza successiva si calcola da">
        <Select name="basis" defaultValue={defaults.basis ?? "data_fissa"}>
          <option value="data_fissa">Calendario fisso (es. ogni 6 mesi dalla prima data)</option>
          <option value="ultimo_completamento">Data in cui l&apos;intervento viene completato</option>
        </Select>
      </Field>
      <Field label="Assegna sempre a">
        <Select name="default_assignee" defaultValue={defaults.default_assignee ?? ""}>
          <option value="">Da assegnare ogni volta</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </Select>
      </Field>
      <Field label="Priorità degli OdL">
        <Select name="priority" defaultValue={defaults.priority ?? "media"}>
          <option value="bassa">Bassa</option>
          <option value="media">Media</option>
          <option value="alta">Alta</option>
          <option value="urgente">Urgente</option>
        </Select>
      </Field>

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3 sm:col-span-2">
        <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
          <input type="checkbox" name="is_legal" checked={legal} onChange={(e) => setLegal(e.target.checked)} className="h-6 w-6" />
          Scadenza di legge (compare nello scadenzario normativo)
        </label>
        {legal && (
          <Field label="Riferimento normativo">
            <Input name="legal_reference" maxLength={300} defaultValue={defaults.legal_reference ?? ""} placeholder="Es. DM 1/9/2021, UNI 9994-1" />
          </Field>
        )}
      </div>

      <div className="sm:col-span-2">
        <Field label="Istruzioni per il tecnico (facoltative)">
          <textarea name="description" rows={2} defaultValue={defaults.description ?? ""} className={`${inputCls} py-2`} />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Checklist" hint='Una voce per riga. "[numero bar]" per un valore misurato, "[ok/ko]" per un esito. Viene copiata in ogni OdL.'>
          <textarea
            name="checklist"
            rows={5}
            defaultValue={defaults.checklist}
            className={`${inputCls} py-2 font-mono text-sm`}
            placeholder={"Verifica visiva\nPressione [numero bar]\nProva di funzionamento [ok/ko]"}
          />
        </Field>
      </div>
      {editing && (
        <label className="flex min-h-11 items-center gap-3 text-sm sm:col-span-2">
          <input type="checkbox" name="active" defaultChecked={defaults.active} className="h-6 w-6" />
          Piano attivo (se lo spegni non genera più OdL)
        </label>
      )}
      <div className="flex flex-col gap-2 sm:col-span-2">
        {state?.error && <Notice kind="error">{state.error}</Notice>}
        <Button disabled={pending} className="sm:w-fit">{pending ? "Salvataggio..." : editing ? "Salva modifiche" : "Crea piano"}</Button>
      </div>
    </form>
  );
}
