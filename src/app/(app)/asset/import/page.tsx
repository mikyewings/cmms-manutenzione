import { requireRole } from "@/lib/auth";
import { Card, PageTitle } from "@/components/ui";
import { ImportForm } from "./import-form";

export default async function ImportPage() {
  await requireRole("responsabile");
  return (
    <>
      <PageTitle>Importa asset da Excel</PageTitle>
      <Card className="mb-4 text-sm text-slate-700">
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            Scarica il{" "}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- download, non una pagina */}
            <a href="/asset/import/modello" className="text-blue-700 underline">modello Excel</a> e copia
            le tue anagrafiche nelle colonne indicate (istruzioni nel secondo foglio).
          </li>
          <li>Indica per ogni riga il codice dell&apos;elemento che la contiene: così si costruisce l&apos;albero.</li>
          <li>Verifica il file: nessun dato viene scritto finché non premi Importa.</li>
          <li>Se un codice esiste già, la riga aggiorna quell&apos;elemento e il suo QR resta lo stesso.</li>
        </ol>
      </Card>
      <Card>
        <ImportForm />
      </Card>
    </>
  );
}
