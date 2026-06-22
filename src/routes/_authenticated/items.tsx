import { createFileRoute } from "@tanstack/react-router";
import { ItemsLibrary } from "@/components/items-library";

export const Route = createFileRoute("/_authenticated/items")({
  component: () => (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Items</h1>
        <p className="text-sm text-muted-foreground">Reusable materials with standard unit costs.</p>
      </div>
      <ItemsLibrary />
    </div>
  ),
});
