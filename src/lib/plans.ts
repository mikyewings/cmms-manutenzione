import type { WoPriority, WoStatus } from "./wo";

export const FREQ_UNITS = ["giorni", "settimane", "mesi", "anni"] as const;
export type FreqUnit = (typeof FREQ_UNITS)[number];
export type PlanBasis = "data_fissa" | "ultimo_completamento";

export type ChecklistItem = { text: string; answer_type: "spunta" | "numero" | "ok_ko"; unit: string | null };

export type Plan = {
  id: string;
  node_id: string;
  name: string;
  category: string | null;
  description: string | null;
  freq_unit: FreqUnit;
  freq_interval: number;
  basis: PlanBasis;
  lead_days: number;
  next_due: string;
  last_done_on: string | null;
  is_legal: boolean;
  legal_reference: string | null;
  default_assignee: string | null;
  priority: WoPriority;
  checklist: ChecklistItem[];
  active: boolean;
};

/** Riga della vista plan_schedule. */
export type ScheduleRow = {
  id: string;
  name: string;
  category: string | null;
  node_id: string;
  node_code: string;
  node_name: string;
  freq_unit: FreqUnit;
  freq_interval: number;
  basis: PlanBasis;
  lead_days: number;
  next_due: string;
  last_done_on: string | null;
  is_legal: boolean;
  legal_reference: string | null;
  default_assignee: string | null;
  active: boolean;
  priority: WoPriority;
  open_wo_id: string | null;
  open_wo_number: number | null;
  open_wo_status: WoStatus | null;
  open_wo_due: string | null;
  due_on: string;
};

export const CATEGORIES = ["Antincendio", "Serbatoi e recipienti a pressione", "Impianti elettrici", "Sollevamento", "Macchine", "Edificio"];

const UNIT_LABEL: Record<FreqUnit, [string, string]> = {
  giorni: ["giorno", "giorni"],
  settimane: ["settimana", "settimane"],
  mesi: ["mese", "mesi"],
  anni: ["anno", "anni"],
};

export function frequencyLabel(unit: FreqUnit, n: number) {
  if (n === 1) return { giorni: "Ogni giorno", settimane: "Ogni settimana", mesi: "Ogni mese", anni: "Ogni anno" }[unit];
  if (unit === "mesi" && n === 6) return "Ogni 6 mesi (semestrale)";
  return `Ogni ${n} ${UNIT_LABEL[unit][1]}`;
}

export function romeToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date());
}

export function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(fromIso: string, toIso: string) {
  return Math.round((Date.parse(`${toIso}T12:00:00Z`) - Date.parse(`${fromIso}T12:00:00Z`)) / 86400000);
}

export type DueState = "scaduta" | "in_scadenza" | "ok";

/** In scadenza: entro l'anticipo del piano, e comunque entro 30 giorni per le scadenze di legge. */
export function dueState(row: Pick<ScheduleRow, "due_on" | "lead_days" | "is_legal">, today = romeToday()): DueState {
  const days = daysBetween(today, row.due_on);
  if (days < 0) return "scaduta";
  if (days <= Math.max(row.lead_days, row.is_legal ? 30 : 0)) return "in_scadenza";
  return "ok";
}

export const DUE_LABEL: Record<DueState, string> = { scaduta: "Scaduta", in_scadenza: "In scadenza", ok: "In regola" };
export const DUE_STYLE: Record<DueState, string> = {
  scaduta: "bg-red-600 text-white",
  in_scadenza: "bg-amber-100 text-amber-900",
  ok: "bg-green-100 text-green-800",
};

export function dueText(dueOn: string, today = romeToday()) {
  const d = daysBetween(today, dueOn);
  if (d === 0) return "scade oggi";
  if (d === 1) return "scade domani";
  if (d > 0) return `tra ${d} giorni`;
  if (d === -1) return "scaduta ieri";
  return `scaduta da ${-d} giorni`;
}

/** Checklist del piano in testo modificabile, con la stessa sintassi del modulo OdL. */
export function checklistToText(items: ChecklistItem[]) {
  return items
    .map((i) => (i.answer_type === "numero" ? `${i.text} [numero${i.unit ? ` ${i.unit}` : ""}]` : i.answer_type === "ok_ko" ? `${i.text} [ok/ko]` : i.text))
    .join("\n");
}

/**
 * Modelli pronti per i piani più comuni. Le periodicità sono quelle usuali delle norme citate:
 * vanno confermate con il manutentore antincendio o con il libretto dell'attrezzatura.
 */
export type PlanPreset = {
  key: string;
  label: string;
  name: string;
  category: string;
  freq_unit: FreqUnit;
  freq_interval: number;
  lead_days: number;
  is_legal: boolean;
  legal_reference: string;
  priority: WoPriority;
  checklist: string;
  note?: string;
};

export const PRESETS: PlanPreset[] = [
  {
    key: "estintori-sorveglianza",
    label: "Estintori: sorveglianza mensile",
    name: "Sorveglianza estintori",
    category: "Antincendio",
    freq_unit: "mesi",
    freq_interval: 1,
    lead_days: 5,
    is_legal: true,
    legal_reference: "DM 1/9/2021, UNI 9994-1 (sorveglianza)",
    priority: "media",
    checklist: "Estintore presente e nella posizione indicata\nSegnaletica visibile e accesso libero\nManometro in zona verde [ok/ko]\nSigillo e spina di sicurezza integri [ok/ko]\nCartellino di manutenzione presente e leggibile",
  },
  {
    key: "estintori-controllo",
    label: "Estintori: controllo semestrale (ditta)",
    name: "Controllo periodico estintori",
    category: "Antincendio",
    freq_unit: "mesi",
    freq_interval: 6,
    lead_days: 20,
    is_legal: true,
    legal_reference: "DM 1/9/2021, UNI 9994-1 (controllo periodico)",
    priority: "alta",
    checklist: "Controllo eseguito dalla ditta incaricata [ok/ko]\nCartellini aggiornati\nRapporto della ditta caricato nelle foto e documenti",
    note: "Revisione e collaudo hanno periodicità diverse per tipo di estintore (es. polvere, CO2): crea un piano per ciascuna.",
  },
  {
    key: "idranti",
    label: "Idranti e naspi: controllo semestrale",
    name: "Controllo idranti e naspi",
    category: "Antincendio",
    freq_unit: "mesi",
    freq_interval: 6,
    lead_days: 20,
    is_legal: true,
    legal_reference: "DM 1/9/2021, UNI 10779 / UNI EN 671-3",
    priority: "alta",
    checklist: "Cassette integre e accessibili\nTubazioni e lance in buono stato [ok/ko]\nPressione statica [numero bar]\nPressione dinamica [numero bar]\nRapporto della ditta caricato",
  },
  {
    key: "porte-rei",
    label: "Porte tagliafuoco: controllo semestrale",
    name: "Controllo porte tagliafuoco e uscite di emergenza",
    category: "Antincendio",
    freq_unit: "mesi",
    freq_interval: 6,
    lead_days: 20,
    is_legal: true,
    legal_reference: "DM 1/9/2021",
    priority: "alta",
    checklist: "Chiusura automatica funzionante [ok/ko]\nManiglioni antipanico funzionanti [ok/ko]\nGuarnizioni e cerniere integre\nPercorsi di esodo liberi",
  },
  {
    key: "luci-emergenza",
    label: "Luci di emergenza: prova mensile",
    name: "Prova illuminazione di emergenza",
    category: "Antincendio",
    freq_unit: "mesi",
    freq_interval: 1,
    lead_days: 5,
    is_legal: true,
    legal_reference: "UNI EN 50172, UNI 11222",
    priority: "media",
    checklist: "Prova di accensione di tutte le lampade [ok/ko]\nLampade guaste [numero pz]\nSpie di ricarica accese",
    note: "La prova di autonomia completa è di norma annuale: crea un secondo piano.",
  },
  {
    key: "recipiente-funzionamento",
    label: "Recipiente a pressione: verifica di funzionamento",
    name: "Verifica periodica di funzionamento recipiente a pressione",
    category: "Serbatoi e recipienti a pressione",
    freq_unit: "anni",
    freq_interval: 2,
    lead_days: 60,
    is_legal: true,
    legal_reference: "D.Lgs. 81/2008 art. 71, DM 11/4/2011, DM 329/2004",
    priority: "alta",
    checklist: "Verifica richiesta all'ente (INAIL o organismo abilitato)\nVerbale di verifica ricevuto [ok/ko]\nVerbale caricato nelle foto e documenti",
    note: "La periodicità dipende da categoria e fluido (allegato VII del DM 11/4/2011): controllala sul libretto e correggi la frequenza.",
  },
  {
    key: "recipiente-integrita",
    label: "Recipiente a pressione: verifica di integrità",
    name: "Verifica periodica di integrità recipiente a pressione",
    category: "Serbatoi e recipienti a pressione",
    freq_unit: "anni",
    freq_interval: 10,
    lead_days: 90,
    is_legal: true,
    legal_reference: "D.Lgs. 81/2008 art. 71, DM 11/4/2011, DM 329/2004",
    priority: "alta",
    checklist: "Verifica richiesta all'ente (INAIL o organismo abilitato)\nVerbale di verifica ricevuto [ok/ko]\nVerbale caricato nelle foto e documenti",
    note: "La periodicità dipende da categoria e fluido (allegato VII del DM 11/4/2011): controllala sul libretto e correggi la frequenza.",
  },
  {
    key: "serbatoio-ispezione",
    label: "Serbatoio: ispezione visiva mensile",
    name: "Ispezione visiva serbatoio",
    category: "Serbatoi e recipienti a pressione",
    freq_unit: "mesi",
    freq_interval: 1,
    lead_days: 5,
    is_legal: false,
    legal_reference: "",
    priority: "media",
    checklist: "Assenza di perdite e trafilamenti [ok/ko]\nBacino di contenimento pulito e asciutto\nTarghe ed etichette leggibili\nLivello [numero %]",
  },
];
