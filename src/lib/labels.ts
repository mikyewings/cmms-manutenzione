export const NODE_TYPES = ["sito", "edificio", "reparto", "impianto", "asset", "componente"] as const;
export type NodeType = (typeof NODE_TYPES)[number];

export const NODE_TYPE_LABEL: Record<NodeType, string> = {
  sito: "Sito",
  edificio: "Edificio",
  reparto: "Reparto",
  impianto: "Impianto / Linea",
  asset: "Asset",
  componente: "Componente",
};

export const ROLE_LABEL = {
  responsabile: "Responsabile",
  tecnico: "Tecnico",
  richiedente: "Richiedente",
} as const;

export type NodeRow = {
  id: string;
  parent_id: string | null;
  type: NodeType;
  code: string;
  name: string;
  serial_number: string | null;
  model: string | null;
  manufacturer: string | null;
  year_built: number | null;
  installed_on: string | null;
  warranty_until: string | null;
  criticality: "A" | "B" | "C" | null;
  notes: string | null;
  qr_token: string;
};

export function siteUrl() {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return (process.env.NEXT_PUBLIC_SITE_URL ?? (vercel ? `https://${vercel}` : "http://localhost:3000")).replace(/\/$/, "");
}
