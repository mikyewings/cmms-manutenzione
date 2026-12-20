"use client";

import { useActionState } from "react";
import { submitReport, type ReportState } from "./actions";
import { Button, Field, Input, Notice, Select, inputCls } from "@/components/ui";

export function ReportForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<ReportState, FormData>(submitReport, null);
  if (state?.done)
    return <Notice kind="ok">Segnalazione inviata. Grazie, il responsabile della manutenzione la prenderà in carico.</Notice>;
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <Field label="Cosa succede?">
        <textarea name="description" required minLength={5} rows={4} className={`${inputCls} py-2`} placeholder="Es. perde olio dal cilindro, rumore anomalo..." />
      </Field>
      <Field label="Quanto è urgente?">
        <Select name="urgency" defaultValue="media">
          <option value="bassa">Bassa, può aspettare</option>
          <option value="media">Media</option>
          <option value="alta">Alta, la macchina è ferma o c&apos;è un rischio</option>
        </Select>
      </Field>
      <Field label="Foto (facoltative, fino a 3)">
        <input type="file" name="photo" accept="image/*" capture="environment" multiple className="text-sm" />
      </Field>
      <Field label="Il tuo nome (facoltativo)">
        <Input name="name" autoComplete="name" />
      </Field>
      <Field label="Telefono o reparto (facoltativo)">
        <Input name="contact" />
      </Field>
      {state?.error && <Notice kind="error">{state.error}</Notice>}
      <Button disabled={pending}>{pending ? "Invio..." : "Invia segnalazione"}</Button>
    </form>
  );
}
