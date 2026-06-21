import { createFileRoute } from "@tanstack/react-router";
import { LabourLibrary } from "@/components/labour-library";

export const Route = createFileRoute("/_authenticated/labour")({
  component: () => (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Labour</h1>
        <p className="text-sm text-muted-foreground">Reusable labour roles and standard rates.</p>
      </div>
      <LabourLibrary />
    </div>
  ),
});
