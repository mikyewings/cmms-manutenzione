export const WO_STATUS = ["aperto", "assegnato", "in_lavorazione", "attesa_ricambi", "completato", "chiuso"] as const;
export type WoStatus = (typeof WO_STATUS)[number];
export const WO_PRIORITY = ["bassa", "media", "alta", "urgente"] as const;
export type WoPriority = (typeof WO_PRIORITY)[number];

export const STATUS_LABEL: Record<WoStatus, string> = {
  aperto: "Da assegnare",
  assegnato: "Assegnato",
  in_lavorazione: "In lavorazione",
  attesa_ricambi: "Attesa ricambi",
  completato: "Completato",
  chiuso: "Chiuso",
};

export const STATUS_STYLE: Record<WoStatus, string> = {
  aperto: "bg-slate-100 text-slate-700",
  assegnato: "bg-slate-100 text-slate-800",
  in_lavorazione: "bg-blue-100 text-blue-800",
  attesa_ricambi: "bg-orange-100 text-orange-800",
  completato: "bg-green-100 text-green-800",
  chiuso: "bg-slate-200 text-slate-600",
};

export const PRIORITY_LABEL: Record<WoPriority, string> = { bassa: "Bassa", media: "Media", alta: "Alta", urgente: "Urgente" };
export const PRIORITY_STYLE: Record<WoPriority, string> = {
  bassa: "bg-slate-100 text-slate-700",
  media: "bg-amber-100 text-amber-800",
  alta: "bg-red-100 text-red-700",
  urgente: "bg-red-600 text-white",
};

export const URGENCY_LABEL = { bassa: "Bassa", media: "Media", alta: "Alta" } as const;
export const URGENCY_STYLE = {
  bassa: "bg-slate-100 text-slate-700",
  media: "bg-amber-100 text-amber-800",
  alta: "bg-red-100 text-red-700",
} as const;
export const URGENCY_TO_PRIORITY = { bassa: "bassa", media: "media", alta: "alta" } as const;

export const OPEN_STATUSES: WoStatus[] = ["aperto", "assegnato", "in_lavorazione", "attesa_ricambi"];

export type WorkOrder = {
  id: string;
  number: number;
  node_id: string;
  title: string;
  description: string | null;
  type: "correttiva" | "preventiva";
  priority: WoPriority;
  status: WoStatus;
  due_date: string | null;
  assigned_to: string | null;
  downtime_minutes: number | null;
  completed_at: string | null;
  closed_at: string | null;
  created_at: string;
};

export type TaskRow = {
  id: string;
  position: number;
  text: string;
  answer_type: "spunta" | "numero" | "ok_ko";
  unit: string | null;
  value_bool: boolean | null;
  value_num: number | null;
  done_at: string | null;
};

/** Righe di checklist da testo: una voce per riga; "[numero kg]" o "[ok/ko]" in fondo cambiano il tipo. */
export function parseChecklist(text: string) {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 50)
    .map((line, i) => {
      const num = line.match(/\[numero(?:\s+([^\]]{1,10}))?\]\s*$/i);
      const okko = /\[ok\/?ko\]\s*$/i.test(line);
      const clean = line.replace(/\[(numero[^\]]*|ok\/?ko)\]\s*$/i, "").trim().slice(0, 300);
      return {
        position: i + 1,
        text: clean,
        answer_type: num ? ("numero" as const) : okko ? ("ok_ko" as const) : ("spunta" as const),
        unit: num?.[1]?.trim() || null,
      };
    })
    .filter((t) => t.text);
}

export function formatDate(d: string | null) {
  if (!d) return "";
  const [y, m, day] = d.slice(0, 10).split("-");
  return `${day}/${m}/${y}`;
}

export function isOverdue(wo: Pick<WorkOrder, "due_date" | "status">) {
  return !!wo.due_date && OPEN_STATUSES.includes(wo.status) && wo.due_date < new Date().toISOString().slice(0, 10);
}
