"use client";

import { useActionState } from "react";
import { saveNode, type FormState } from "./actions";
import { Button, Field, Input, Notice, Select, inputCls } from "@/components/ui";
import { NODE_TYPES, NODE_TYPE_LABEL, type NodeRow } from "@/lib/labels";

type Option = { id: string; label: string };

export function NodeForm({
  node,
  parents,
  defaultParent,
  readOnly,
}: {
  node?: NodeRow;
  parents: Option[];
  defaultParent?: string;
  readOnly?: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveNode, null);
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <fieldset disabled={readOnly} className="contents">
        {node && <input type="hidden" name="id" value={node.id} />}
        <Field label="Codice">
          <Input name="code" defaultValue={node?.code} required maxLength={50} />
        </Field>
        <Field label="Nome">
          <Input name="name" defaultValue={node?.name} required maxLength={200} />
        </Field>
        <Field label="Tipo">
          <Select name="type" defaultValue={node?.type ?? "asset"}>
            {NODE_TYPES.map((t) => (
              <option key={t} value={t}>{NODE_TYPE_LABEL[t]}</option>
            ))}
          </Select>
        </Field>
        <Field label="Si trova in">
          <Select name="parent_id" defaultValue={node?.parent_id ?? defaultParent ?? ""}>
            <option value="">(livello principale)</option>
            {parents.filter((p) => p.id !== node?.id).map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Matricola">
          <Input name="serial_number" defaultValue={node?.serial_number ?? ""} />
        </Field>
        <Field label="Modello">
          <Input name="model" defaultValue={node?.model ?? ""} />
        </Field>
        <Field label="Costruttore">
          <Input name="manufacturer" defaultValue={node?.manufacturer ?? ""} />
        </Field>
        <Field label="Anno di costruzione">
          <Input name="year_built" type="number" min={1900} max={2100} defaultValue={node?.year_built ?? ""} />
        </Field>
        <Field label="Data installazione">
          <Input name="installed_on" type="date" defaultValue={node?.installed_on ?? ""} />
        </Field>
        <Field label="Scadenza garanzia">
          <Input name="warranty_until" type="date" defaultValue={node?.warranty_until ?? ""} />
        </Field>
        <Field label="Criticità" hint="A = fermo produzione, C = impatto minimo">
          <Select name="criticality" defaultValue={node?.criticality ?? ""}>
            <option value="">Non indicata</option>
            <option value="A">A, alta</option>
            <option value="B">B, media</option>
            <option value="C">C, bassa</option>
          </Select>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Note">
            <textarea name="notes" rows={3} defaultValue={node?.notes ?? ""} className={`${inputCls} py-2`} />
          </Field>
        </div>
      </fieldset>
      {!readOnly && (
        <div className="flex flex-col gap-2 sm:col-span-2">
          {state?.error && <Notice kind="error">{state.error}</Notice>}
          {state?.ok && <Notice kind="ok">{state.ok}</Notice>}
          <Button disabled={pending} className="sm:w-fit">{pending ? "Salvataggio..." : node ? "Salva modifiche" : "Crea"}</Button>
        </div>
      )}
    </form>
  );
}
