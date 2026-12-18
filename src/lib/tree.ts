import type { NodeRow } from "./labels";

export type TreeNode = NodeRow & { children: TreeNode[] };

export function buildTree(rows: NodeRow[]): TreeNode[] {
  const byId = new Map<string, TreeNode>();
  rows.forEach((r) => byId.set(r.id, { ...r, children: [] }));
  const roots: TreeNode[] = [];
  byId.forEach((n) => {
    const parent = n.parent_id ? byId.get(n.parent_id) : undefined;
    if (parent) parent.children.push(n);
    else roots.push(n);
  });
  const sort = (list: TreeNode[]) => {
    list.sort((a, b) => a.code.localeCompare(b.code, "it", { numeric: true }));
    list.forEach((c) => sort(c.children));
  };
  sort(roots);
  return roots;
}

/** Percorso dalla radice al nodo, escluso il nodo stesso. */
export function pathOf(rows: NodeRow[], id: string): NodeRow[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const out: NodeRow[] = [];
  let cur = byId.get(id)?.parent_id;
  const seen = new Set<string>();
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const n = byId.get(cur);
    if (!n) break;
    out.unshift(n);
    cur = n.parent_id;
  }
  return out;
}

/** Id del nodo e di tutti i discendenti. */
export function subtreeIds(rows: NodeRow[], id: string): string[] {
  const kids = new Map<string, string[]>();
  rows.forEach((r) => {
    if (r.parent_id) kids.set(r.parent_id, [...(kids.get(r.parent_id) ?? []), r.id]);
  });
  const out: string[] = [];
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    out.push(cur);
    stack.push(...(kids.get(cur) ?? []));
  }
  return out;
}
