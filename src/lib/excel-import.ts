import ExcelJS from "exceljs";
import { NODE_TYPES, type NodeType } from "./labels";

export const COLUMNS = [
  { key: "code", header: "codice", note: "Obbligatorio, univoco (es. PRD-PRS-01)" },
  { key: "name", header: "nome", note: "Obbligatorio" },
  { key: "type", header: "tipo", note: "sito, edificio, reparto, impianto, asset, componente" },
  { key: "parent_code", header: "codice_padre", note: "Codice dell'elemento che lo contiene; vuoto = livello principale" },
  { key: "serial_number", header: "matricola", note: "" },
  { key: "model", header: "modello", note: "" },
  { key: "manufacturer", header: "costruttore", note: "" },
  { key: "year_built", header: "anno", note: "Anno di costruzione, es. 2015" },
  { key: "installed_on", header: "data_installazione", note: "Data, es. 15/03/2018" },
  { key: "warranty_until", header: "scadenza_garanzia", note: "Data" },
  { key: "criticality", header: "criticita", note: "A, B o C" },
  { key: "notes", header: "note", note: "" },
] as const;

export type ImportRow = {
  line: number;
  code: string;
  name: string;
  type: NodeType;
  parent_code: string | null;
  serial_number: string | null;
  model: string | null;
  manufacturer: string | null;
  year_built: number | null;
  installed_on: string | null;
  warranty_until: string | null;
  criticality: "A" | "B" | "C" | null;
  notes: string | null;
};

const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/[\s.-]+/g, "_");

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("text" in v && typeof v.text === "string") return v.text;
    if ("result" in v) return cellText(v.result as ExcelJS.CellValue);
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    return "";
  }
  return String(v).trim();
}

function toDate(v: ExcelJS.CellValue): string | null | "invalid" {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = cellText(v);
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return "invalid";
}

export async function parseWorkbook(buffer: ArrayBuffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  if (!ws) return { rows: [], errors: ["Il file non contiene fogli."] };

  const header = ws.getRow(1);
  const colIndex = new Map<string, number>();
  header.eachCell((cell, col) => {
    const h = norm(cellText(cell.value));
    const match = COLUMNS.find((c) => norm(c.header) === h);
    if (match) colIndex.set(match.key, col);
  });
  const missing = (["code", "name", "type"] as const).filter((k) => !colIndex.has(k));
  if (missing.length)
    return { rows: [], errors: [`Mancano le colonne obbligatorie: ${missing.map((k) => COLUMNS.find((c) => c.key === k)!.header).join(", ")}. Usa il modello.`] };

  const rows: ImportRow[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  const get = (r: ExcelJS.Row, key: string) => {
    const c = colIndex.get(key);
    return c ? r.getCell(c).value : null;
  };

  ws.eachRow((r, line) => {
    if (line === 1) return;
    const code = cellText(get(r, "code"));
    const name = cellText(get(r, "name"));
    if (!code && !name) return;
    const err = (m: string) => errors.push(`Riga ${line}: ${m}`);
    if (!code) return err("codice mancante");
    if (!name) return err("nome mancante");
    if (code.length > 50) return err("codice più lungo di 50 caratteri");
    const key = code.toUpperCase();
    if (seen.has(key)) return err(`codice ${code} ripetuto nel file`);
    seen.add(key);
    const typeRaw = norm(cellText(get(r, "type")) || "asset");
    const type = NODE_TYPES.find((t) => t === typeRaw || (t === "impianto" && typeRaw === "linea"));
    if (!type) return err(`tipo "${cellText(get(r, "type"))}" non valido`);
    const yearS = cellText(get(r, "year_built"));
    const year = yearS ? Number(yearS) : null;
    if (yearS && (!Number.isInteger(year) || year! < 1900 || year! > 2100)) return err(`anno "${yearS}" non valido`);
    const inst = toDate(get(r, "installed_on"));
    const warr = toDate(get(r, "warranty_until"));
    if (inst === "invalid") return err("data installazione non leggibile");
    if (warr === "invalid") return err("scadenza garanzia non leggibile");
    const critS = cellText(get(r, "criticality")).toUpperCase();
    if (critS && !["A", "B", "C"].includes(critS)) return err(`criticità "${critS}" non valida`);
    const opt = (k: string) => cellText(get(r, k)) || null;
    rows.push({
      line,
      code,
      name: name.slice(0, 200),
      type,
      parent_code: opt("parent_code"),
      serial_number: opt("serial_number"),
      model: opt("model"),
      manufacturer: opt("manufacturer"),
      year_built: year,
      installed_on: inst,
      warranty_until: warr,
      criticality: (critS || null) as ImportRow["criticality"],
      notes: opt("notes"),
    });
  });
  return { rows, errors };
}

/** Ordina le righe in modo che ogni padre venga prima dei figli; segnala padri mancanti e cicli. */
export function orderByParent(rows: ImportRow[], existingCodes: Set<string>) {
  const errors: string[] = [];
  const inFile = new Map(rows.map((r) => [r.code.toUpperCase(), r]));
  const ordered: ImportRow[] = [];
  const done = new Set<string>();
  const visiting = new Set<string>();
  const visit = (r: ImportRow): boolean => {
    const key = r.code.toUpperCase();
    if (done.has(key)) return true;
    if (visiting.has(key)) {
      errors.push(`Riga ${r.line}: ${r.code} fa parte di un ciclo di codici padre`);
      return false;
    }
    visiting.add(key);
    if (r.parent_code) {
      const pk = r.parent_code.toUpperCase();
      if (pk === key) {
        errors.push(`Riga ${r.line}: ${r.code} non può essere padre di se stesso`);
        return false;
      }
      const parent = inFile.get(pk);
      if (parent) {
        if (!visit(parent)) return false;
      } else if (!existingCodes.has(pk)) {
        errors.push(`Riga ${r.line}: codice padre ${r.parent_code} non trovato né nel file né nell'anagrafica`);
        return false;
      }
    }
    visiting.delete(key);
    done.add(key);
    ordered.push(r);
    return true;
  };
  rows.forEach(visit);
  return { ordered, errors };
}

export async function buildTemplate() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Asset");
  ws.columns = COLUMNS.map((c) => ({ header: c.header, key: c.key, width: Math.max(14, c.header.length + 4) }));
  ws.getRow(1).font = { bold: true };
  ws.addRows([
    { code: "STAB", name: "Stabilimento principale", type: "sito" },
    { code: "PRD", name: "Reparto produzione", type: "reparto", parent_code: "STAB" },
    { code: "PRD-L1", name: "Linea 1", type: "impianto", parent_code: "PRD" },
    { code: "PRD-L1-PRS01", name: "Pressa idraulica 250 t", type: "asset", parent_code: "PRD-L1", serial_number: "SN12345", model: "HP250", manufacturer: "Esempio Srl", year_built: 2015, installed_on: "15/03/2016", criticality: "A" },
  ]);
  const help = wb.addWorksheet("Istruzioni");
  help.columns = [{ header: "colonna", width: 22 }, { header: "come compilarla", width: 80 }];
  help.getRow(1).font = { bold: true };
  COLUMNS.forEach((c) => help.addRow([c.header, c.note]));
  help.addRow([]);
  help.addRow(["", "Se un codice esiste già nell'anagrafica, la riga aggiorna quell'elemento."]);
  help.addRow(["", "Cancella le righe di esempio prima di importare."]);
  return wb.xlsx.writeBuffer();
}
