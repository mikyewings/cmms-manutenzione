import { requireRole } from "@/lib/auth";
import { loadAllNodes, parentOptions } from "@/lib/nodes";
import { Card, PageTitle } from "@/components/ui";
import { NodeForm } from "../node-form";

export default async function NewNodePage({ searchParams }: PageProps<"/asset/nuovo">) {
  await requireRole("responsabile");
  const { padre } = await searchParams;
  const rows = await loadAllNodes();
  return (
    <>
      <PageTitle>Nuovo elemento</PageTitle>
      <Card>
        <NodeForm parents={parentOptions(rows)} defaultParent={typeof padre === "string" ? padre : undefined} />
      </Card>
    </>
  );
}
