"use client";

import Link from "next/link";
import { useActionState, useRef } from "react";
import { importAssets, type ImportState } from "./actions";
import { Button, Notice } from "@/components/ui";

export function ImportForm() {
  const [state, action, pending] = useActionState<ImportState, FormData>(importAssets, null);
  const modeRef = useRef<HTMLInputElement>(null);
  const verified = state && !state.errors.length && state.summary && !state.applied;
  return (
    <form action={action} className="flex flex-col gap-4">
      <input ref={modeRef} type="hidden" name="mode" defaultValue="verifica" />
      <input type="file" name="file" accept=".xlsx" required className="text-sm" />
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={pending} onClick={() => modeRef.current && (modeRef.current.value = "verifica")}>
          {pending ? "Elaborazione..." : "1. Verifica il file"}
        </Button>
        <Button disabled={pending || !verified} onClick={() => modeRef.current && (modeRef.current.value = "importa")}>
          2. Importa
        </Button>
      </div>
      {state?.errors.length ? (
        <div className="flex flex-col gap-1">
          <Notice kind="error">Il file ha {state.errors.length} problemi da correggere prima dell&apos;import:</Notice>
          <ul className="max-h-72 list-disc overflow-auto pl-6 text-sm text-red-800">
            {state.errors.slice(0, 200).map((e) => <li key={e}>{e}</li>)}
          </ul>
        </div>
      ) : null}
      {verified && (
        <Notice>
          File valido: {state.summary!.total} righe, {state.summary!.nuovi} nuove e {state.summary!.aggiornati} da aggiornare.
          Premi &quot;Importa&quot; per confermare (il file resta selezionato).
        </Notice>
      )}
      {state?.applied && (
        <Notice kind="ok">
          Import completato: {state.summary!.nuovi} creati, {state.summary!.aggiornati} aggiornati.{" "}
          <Link href="/asset" className="underline">Vai all&apos;anagrafica</Link>
        </Notice>
      )}
    </form>
  );
}
