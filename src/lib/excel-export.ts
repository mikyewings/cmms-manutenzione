import ExcelJS from "exceljs";
import { NextResponse } from "next/server";

export type ExportColumn = { header: string; key: string; width?: number };

/** Foglio Excel con intestazione bloccata e filtri, restituito come download. */
export async function xlsxResponse(filename: string, sheet: string, columns: ExportColumn[], rows: Record<string, unknown>[]) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheet, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = columns.map((c) => ({ header: c.header, key: c.key, width: c.width ?? 16 }));
  ws.getRow(1).font = { bold: true };
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  // le date restano testo "gg/mm/aaaa": nessun problema di fuso orario nell'apertura del file
  rows.forEach((r) => ws.addRow(r));
  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(Buffer.from(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
