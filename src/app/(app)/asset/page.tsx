import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { loadAllNodes } from "@/lib/nodes";
import { buildTree, pathOf, type TreeNode } from "@/lib/tree";
import { NODE_TYPE_LABEL } from "@/lib/labels";
import { Card, Input, PageTitle } from "@/components/ui";

function Branch({ nodes, depth }: { nodes: TreeNode[]; depth: number }) {
  return (
    <ul className={depth ? "ml-4 border-l border-slate-200 pl-3" : ""}>
      {nodes.map((n) => (
        <li key={n.id} className="py-0.5">
          {n.children.length ? (
            <details open={depth < 2}>
              <summary className="cursor-pointer py-1">
                <NodeLink n={n} />
              </summary>
              <Branch nodes={n.children} depth={depth + 1} />
            </details>
          ) : (
            <div className="py-1 pl-4">
              <NodeLink n={n} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function NodeLink({ n }: { n: TreeNode | (TreeNode & { path?: string }) }) {
  return (
    <Link href={`/asset/${n.id}`} className="hover:underline">
      <span className="font-mono text-xs text-slate-500">{n.code}</span>{" "}
      <span className="text-slate-900">{n.name}</span>{" "}
      <span className="text-xs text-slate-400">{NODE_TYPE_LABEL[n.type]}</span>
      {n.criticality === "A" && <span className="ml-2 rounded bg-red-100 px-1.5 text-xs text-red-700">A</span>}
    </Link>
  );
}

export default async function AssetPage({ searchParams }: PageProps<"/asset">) {
  const me = await requireRole("responsabile", "tecnico");
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim().toLowerCase() : "";
  const rows = await loadAllNodes();
  const tree = buildTree(rows);
  const results = query
    ? rows.filter((r) =>
        [r.code, r.name, r.serial_number, r.model, r.manufacturer].some((v) => v?.toLowerCase().includes(query)),
      )
    : [];

  return (
    <>
      <PageTitle
        actions={
          me.role === "responsabile" && (
            <>
              <Link href="/asset/nuovo" className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white">Nuovo</Link>
              <Link href="/asset/import" className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm">Importa da Excel</Link>
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- PDF, non una pagina */}
              <a href="/asset/etichette" className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm">Stampa tutte le etichette QR</a>
            </>
          )
        }
      >
        Asset e ubicazioni
      </PageTitle>
      <form className="mb-4">
        <Input name="q" defaultValue={query} placeholder="Cerca per codice, nome, matricola, modello..." className="w-full" />
      </form>
      <Card>
        {query ? (
          results.length ? (
            <ul className="divide-y divide-slate-100">
              {results.map((r) => (
                <li key={r.id} className="py-2">
                  <Link href={`/asset/${r.id}`} className="hover:underline">
                    <span className="font-mono text-xs text-slate-500">{r.code}</span> {r.name}
                  </Link>
                  <p className="text-xs text-slate-500">{pathOf(rows, r.id).map((p) => p.name).join(" > ")}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">Nessun risultato.</p>
          )
        ) : tree.length ? (
          <Branch nodes={tree} depth={0} />
        ) : (
          <p className="text-sm text-slate-500">
            Nessun elemento. Inizia creando il sito principale oppure importa il file Excel delle anagrafiche.
          </p>
        )}
      </Card>
    </>
  );
}
