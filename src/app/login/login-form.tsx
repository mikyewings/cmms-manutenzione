"use client";

import { useActionState } from "react";
import { signIn } from "./actions";
import { Button, Field, Input, Notice } from "@/components/ui";

export function LoginForm({ next }: { next: string }) {
  const [error, action, pending] = useActionState(signIn, null);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      <Field label="Email">
        <Input name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Password">
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>
      {error && <Notice kind="error">{error}</Notice>}
      <Button disabled={pending}>{pending ? "Accesso..." : "Accedi"}</Button>
    </form>
  );
}
