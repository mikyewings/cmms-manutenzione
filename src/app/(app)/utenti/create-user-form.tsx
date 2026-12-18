"use client";

import { useActionState } from "react";
import { createUser, type UserFormState } from "./actions";
import { Button, Field, Input, Notice, Select } from "@/components/ui";

export function CreateUserForm() {
  const [state, action, pending] = useActionState<UserFormState, FormData>(createUser, null);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <Field label="Nome e cognome"><Input name="full_name" required /></Field>
      <Field label="Email"><Input name="email" type="email" required /></Field>
      <Field label="Ruolo">
        <Select name="role" defaultValue="tecnico">
          <option value="tecnico">Tecnico</option>
          <option value="richiedente">Richiedente</option>
          <option value="responsabile">Responsabile</option>
        </Select>
      </Field>
      <Field label="Password provvisoria" hint="Almeno 10 caratteri">
        <Input name="password" type="text" minLength={10} required autoComplete="off" />
      </Field>
      <div className="flex flex-col gap-2 sm:col-span-2">
        {state?.error && <Notice kind="error">{state.error}</Notice>}
        {state?.ok && <Notice kind="ok">{state.ok}</Notice>}
        <Button disabled={pending} className="sm:w-fit">{pending ? "Creazione..." : "Crea utente"}</Button>
      </div>
    </form>
  );
}
