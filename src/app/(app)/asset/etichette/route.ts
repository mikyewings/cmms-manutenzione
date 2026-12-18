import { NextResponse, type NextRequest } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { getProfile } from "@/lib/auth";
import { loadAllNodes } from "@/lib/nodes";
import { subtreeIds } from "@/lib/tree";
import { siteUrl } from "@/lib/labels";

// Foglio A4 con 21 etichette 70 x 42,3 mm (3 colonne x 7 righe), formato adesivo comune.
const MM = 72 / 25.4;
const COLS = 3;
const ROWS = 7;
const LABEL_W = 70 * MM;
const LABEL_H = 42.3 * MM;
const PAGE_W = 210 * MM;
const PAGE_H = 297 * MM;
const MARGIN_TOP = (PAGE_H - ROWS * LABEL_H) / 2;

// I font standard PDF supportano solo WinAnsi: sostituisce i caratteri non stampabili.
const clean = (s: string) => s.replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "?");

function fit(text: string, size: number, maxW: number, width: (t: string, s: number) => number) {
  let t = clean(text);
  while (t.length > 1 && width(t, size) > maxW) t = t.slice(0, -2) + ".";
  return t;
}

export async function GET(request: NextRequest) {
  const me = await getProfile();
  if (!me || me.role !== "responsabile") return new NextResponse("Non autorizzato", { status: 403 });

  const rows = await loadAllNodes();
  const root = request.nextUrl.searchParams.get("radice");
  const ids = root ? new Set(subtreeIds(rows, root)) : null;
  const selected = rows.filter((r) => !ids || ids.has(r.id));
  if (!selected.length) return new NextResponse("Nessun elemento da stampare", { status: 404 });

  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const qrSize = 32 * MM;
  const pad = 4 * MM;
  let page = pdf.addPage([PAGE_W, PAGE_H]);

  for (let i = 0; i < selected.length; i++) {
    const n = selected[i];
    const slot = i % (COLS * ROWS);
    if (i > 0 && slot === 0) page = pdf.addPage([PAGE_W, PAGE_H]);
    const col = slot % COLS;
    const row = Math.floor(slot / COLS);
    const x = col * LABEL_W;
    const y = PAGE_H - MARGIN_TOP - (row + 1) * LABEL_H;

    const png = await QRCode.toBuffer(`${siteUrl()}/q/${n.qr_token}`, { margin: 0, width: 300, errorCorrectionLevel: "M" });
    const img = await pdf.embedPng(png);
    page.drawImage(img, { x: x + pad, y: y + (LABEL_H - qrSize) / 2, width: qrSize, height: qrSize });

    const tx = x + pad + qrSize + 3 * MM;
    const tw = LABEL_W - (tx - x) - pad;
    const w = (f: typeof font) => (t: string, s: number) => f.widthOfTextAtSize(t, s);
    page.drawText(fit(n.code, 11, tw, w(bold)), { x: tx, y: y + LABEL_H - 14 * MM, size: 11, font: bold });
    const words = clean(n.name).split(/\s+/);
    const lines: string[] = [];
    let cur = "";
    for (const word of words) {
      const next = cur ? `${cur} ${word}` : word;
      if (font.widthOfTextAtSize(next, 8.5) > tw && cur) {
        lines.push(cur);
        cur = word;
      } else cur = next;
    }
    if (cur) lines.push(cur);
    lines.slice(0, 3).forEach((l, li) =>
      page.drawText(fit(l, 8.5, tw, w(font)), { x: tx, y: y + LABEL_H - (19 + li * 4) * MM, size: 8.5, font }),
    );
    page.drawText("Inquadra per segnalare un guasto", { x: tx, y: y + 6 * MM, size: 5.5, font, color: rgb(0.4, 0.4, 0.4) });
  }

  const bytes = await pdf.save();
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="etichette-qr.pdf"`,
    },
  });
}
