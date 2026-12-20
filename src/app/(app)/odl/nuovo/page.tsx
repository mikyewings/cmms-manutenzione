import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadAllNodes, nodeOptions } from "@/lib/nodes";
import { loadAssignees, personName } from "@/lib/people";
import { URGENCY_TO_PRIORITY } from "@/lib/wo";
import { Card, PageTitle } from "@/components/ui";
import { WorkOrderForm } from "../wo-form";

export default async function NewWorkOrderPage({ searchParams }: PageProps<"/odl/nuovo">) {
  await requireRole("responsabile");
  const sp = await searchParams;
  const requestId = typeof sp.segnalazione === "string" ? sp.segnalazione : undefined;
  const assetId = typeof sp.asset === "string" ? sp.asset : undefined;
  const [rows, people] = await Promise.all([loadAllNodes(), loadAssignees()]);

  let defaults: { node_id?: string; title?: string; description?: string; priority?: string; request_id?: string } = { node_id: assetId };
  if (requestId) {
    const supabase = await createClient();
    const { data: req } = await supabase.from("requests").select("id, node_id, description, urgency").eq("id", requestId).single();
    if (req)
      defaults = {
        request_id: req.id,
        node_id: req.node_id,
        title: req.description.split(/[.\n]/)[0].slice(0, 120),
        description: req.description,
        priority: URGENCY_TO_PRIORITY[req.urgency as keyof typeof URGENCY_TO_PRIORITY],
      };
  }

  return (
    <>
      <PageTitle>Nuovo ordine di lavoro</PageTitle>
      <Card>
        <WorkOrderForm
          nodes={nodeOptions(rows)}
          people={people.map((p) => ({ id: p.id, label: personName(p) }))}
          defaults={defaults}
        />
      </Card>
    </>
  );
}

