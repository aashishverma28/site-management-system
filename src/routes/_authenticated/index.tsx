import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, FolderKanban, Package, Users, Wallet } from "lucide-react";
import { formatINR, formatDate } from "@/lib/format";
import { projectsListQuery } from "./projects.index";
import { supabase } from "@/integrations/supabase/client";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const dashboardSummaryQuery = () => ({
  queryKey: ["dashboard"],
  queryFn: async () => {
    const [{ data: totals, error: tErr }, { count: itemCount }, { count: labCount }] = await Promise.all([
      supabase.from("project_totals").select("project_id, materials_total, labour_total, total_cost"),
      supabase.from("project_items").select("id", { count: "exact", head: true }),
      supabase.from("project_labour").select("id", { count: "exact", head: true }),
    ]);
    if (tErr) throw tErr;
    const materials = (totals ?? []).reduce((s, t) => s + Number(t.materials_total ?? 0), 0);
    const labour = (totals ?? []).reduce((s, t) => s + Number(t.labour_total ?? 0), 0);
    const grand = materials + labour;
    return { materials, labour, grand, itemCount: itemCount ?? 0, labCount: labCount ?? 0 };
  },
});

export const Route = createFileRoute("/_authenticated/")({
  component: Home,
});

function Home() {
  const { data: projects = [], isLoading: pLoading } = useQuery(projectsListQuery());
  const { data: summary } = useQuery(dashboardSummaryQuery());

  const grand = summary?.grand ?? 0;
  const materials = summary?.materials ?? 0;
  const labour = summary?.labour ?? 0;
  const chartData = [
    { name: "Materials", value: materials },
    { name: "Labour", value: labour },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <p className="text-sm text-muted-foreground">Overview of all projects and total spend.</p>
        </div>
        <Link to="/projects">
          <Button><Plus className="mr-2 h-4 w-4" /> New project</Button>
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard label="Grand total" value={formatINR(grand)} icon={Wallet} highlight />
        <SummaryCard label="Projects" value={String(projects.length)} icon={FolderKanban} />
        <SummaryCard label="Materials cost" value={formatINR(materials)} icon={Package} />
        <SummaryCard label="Labour cost" value={formatINR(labour)} icon={Users} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Projects</CardTitle>
            <Link to="/projects" className="text-sm text-primary hover:underline">View all</Link>
          </CardHeader>
          <CardContent>
            {pLoading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : projects.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
                <FolderKanban className="h-10 w-10 text-muted-foreground/40" />
                <p className="text-sm text-muted-foreground">No projects yet.</p>
                <Link to="/projects"><Button size="sm">Create your first project</Button></Link>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {projects.slice(0, 6).map((p) => (
                  <Link
                    key={p.id}
                    to="/projects/$projectId"
                    params={{ projectId: p.id }}
                    className="flex items-center justify-between gap-4 py-3 hover:bg-accent/40 -mx-2 px-2 rounded"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium">{p.name}</span>
                        <Badge variant="secondary" className="shrink-0">{p.status}</Badge>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {p.location ? p.location + " · " : ""}Updated {formatDate((p as any).updated_at ?? null)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold">{formatINR(p.total_cost)}</div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Cost split</CardTitle></CardHeader>
          <CardContent>
            {grand === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Add items or labour to a project to see the breakdown.</p>
            ) : (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <XAxis dataKey="name" stroke="var(--muted-foreground)" fontSize={12} />
                    <YAxis stroke="var(--muted-foreground)" fontSize={12} tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} />
                    <Tooltip formatter={(v: number) => formatINR(v)} cursor={{ fill: "var(--accent)" }} />
                    <Bar dataKey="value" fill="var(--primary)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function SummaryCard({
  label, value, icon: Icon, highlight,
}: { label: string; value: string; icon: typeof Wallet; highlight?: boolean }) {
  return (
    <Card className={highlight ? "border-primary/30 bg-primary/5" : ""}>
      <CardContent className="flex items-center justify-between p-5">
        <div>
          <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
          <div className={"mt-1 text-2xl font-semibold " + (highlight ? "text-primary" : "")}>{value}</div>
        </div>
        <div className={"flex h-10 w-10 items-center justify-center rounded-lg " + (highlight ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground")}>
          <Icon className="h-5 w-5" />
        </div>
      </CardContent>
    </Card>
  );
}
