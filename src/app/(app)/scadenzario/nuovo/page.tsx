import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadAllNodes, nodeOptions } from "@/lib/nodes";
import { loadAssignees, personName } from "@/lib/people";
import { PRESETS, addDays, checklistToText, romeToday, type Plan } from "@/lib/plans";
import { Card, Notice, PageTitle } from "@/components/ui";
import { PlanForm, type PlanDefaults } from "../plan-form";

export default async function NewPlanPage({ searchParams }: PageProps<"/scadenzario/nuovo">) {
  await requireRole("responsabile");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const assetId = one("asset");
  const presetKey = one("modello");
  const copyId = one("copia");
  const [rows, people] = await Promise.all([loadAllNodes(), loadAssignees()]);

  const preset = PRESETS.find((p) => p.key === presetKey);
  let defaults: PlanDefaults = { node_id: assetId, next_due: addDays(romeToday(), 30) };
  if (preset) {
    defaults = {
      ...defaults,
      name: preset.name,
      category: preset.category,
      freq_unit: preset.freq_unit,
      freq_interval: preset.freq_interval,
      lead_days: preset.lead_days,
      is_legal: preset.is_legal,
      legal_reference: preset.legal_reference,
      priority: preset.priority,
      checklist: preset.checklist,
    };
  }
  if (copyId) {
    const supabase = await createClient();
    const { data } = await supabase.from("plans").select("*").eq("id", copyId).single();
    const p = data as Plan | null;
    if (p)
      defaults = {
        ...p,
        id: undefined,
        node_id: assetId,
        checklist: checklistToText(p.checklist ?? []),
      };
  }
  const withAsset = (q: string) => `/scadenzario/nuovo?${q}${assetId ? `&asset=${assetId}` : ""}`;

  return (
    <>
      <PageTitle>Nuovo piano di manutenzione</PageTitle>
      {!copyId && (
        <Card className="mb-4">
          <h2 className="mb-2 text-sm font-semibold">Parti da un modello (facoltativo)</h2>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <Link
                key={p.key}
                href={withAsset(`modello=${p.key}`)}
                className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm ${p.key === presetKey ? "bg-blue-700 font-semibold text-white" : "border border-slate-300 bg-white"}`}
              >
                {p.label}
              </Link>
            ))}
          </div>
          {preset && (
            <div className="mt-3">
              <Notice>
                Le periodicità dei modelli sono quelle usuali delle norme citate. Confermale con il tuo manutentore o con il libretto
                dell&apos;attrezzatura prima di salvare.{preset.note ? ` ${preset.note}` : ""}
              </Notice>
            </div>
          )}
        </Card>
      )}
      {copyId && <div className="mb-4"><Notice>Stai creando una copia: scegli l&apos;asset e controlla la scadenza.</Notice></div>}
      <Card>
        <PlanForm
          key={`${presetKey ?? ""}-${copyId ?? ""}`}
          nodes={nodeOptions(rows)}
          people={people.map((p) => ({ id: p.id, label: personName(p) }))}
          defaults={defaults}
        />
      </Card>
    </>
  );
}
