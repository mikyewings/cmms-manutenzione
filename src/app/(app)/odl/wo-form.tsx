"use client";

import { useActionState } from "react";
import { createWorkOrder, type WoFormState } from "./actions";
import { Button, Field, Input, Notice, Select, inputCls } from "@/components/ui";

type Opt = { id: string; label: string };

export function WorkOrderForm({
  nodes,
  people,
  defaults,
}: {
  nodes: Opt[];
  people: Opt[];
  defaults: { node_id?: string; title?: string; description?: string; priority?: string; request_id?: string };
}) {
  const [state, action, pending] = useActionState<WoFormState, FormData>(createWorkOrder, null);
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      {defaults.request_id && <input type="hidden" name="request_id" value={defaults.request_id} />}
      <div className="sm:col-span-2">
        <Field label="Titolo">
          <Input name="title" required maxLength={200} defaultValue={defaults.title} placeholder="Es. Perdita olio cilindro" />
        </Field>
      </div>
      <Field label="Asset o ubicazione">
        <Select name="node_id" required defaultValue={defaults.node_id ?? ""}>
          <option value="" disabled>Scegli...</option>
          {nodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
        </Select>
      </Field>
      <Field label="Tipo">
        <Select name="type" defaultValue="correttiva">
          <option value="correttiva">Correttiva (guasto)</option>
          <option value="preventiva">Preventiva / controllo</option>
        </Select>
      </Field>
      <Field label="Assegna a">
        <Select name="assigned_to" defaultValue="">
          <option value="">Da assegnare</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </Select>
      </Field>
      <Field label="Priorità">
        <Select name="priority" defaultValue={defaults.priority ?? "media"}>
          <option value="bassa">Bassa</option>
          <option value="media">Media</option>
          <option value="alta">Alta</option>
          <option value="urgente">Urgente</option>
        </Select>
      </Field>
      <Field label="Scadenza">
        <Input name="due_date" type="date" />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Descrizione">
          <textarea name="description" rows={3} defaultValue={defaults.description} className={`${inputCls} py-2`} />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Checklist (facoltativa)" hint='Una voce per riga. Aggiungi "[numero bar]" per un valore misurato o "[ok/ko]" per un esito.'>
          <textarea
            name="checklist"
            rows={4}
            className={`${inputCls} py-2 font-mono text-sm`}
            placeholder={"Verificare assenza perdite\nPressione circuito [numero bar]\nProva di funzionamento [ok/ko]"}
          />
        </Field>
      </div>
      <div className="flex flex-col gap-2 sm:col-span-2">
        {state?.error && <Notice kind="error">{state.error}</Notice>}
        <Button disabled={pending} className="sm:w-fit">{pending ? "Creazione..." : "Crea ordine di lavoro"}</Button>
      </div>
    </form>
  );
}
