import { NextResponse } from "next/server";
import { getProfile } from "@/lib/auth";
import { buildTemplate } from "@/lib/excel-import";

export async function GET() {
  const me = await getProfile();
  if (!me || me.role !== "responsabile") return new NextResponse("Non autorizzato", { status: 403 });
  const buf = await buildTemplate();
  return new NextResponse(Buffer.from(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="modello-import-asset.xlsx"',
    },
  });
}
