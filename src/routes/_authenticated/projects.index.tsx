import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Plus, Search, Pencil, Trash2, FolderKanban } from "lucide-react";
import { formatINR, formatDate } from "@/lib/format";

type ProjectRow = {
  id: string;
  name: string;
  location: string | null;
  client_name: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  notes: string | null;
};

type ProjectWithTotal = ProjectRow & { total_cost: number };

export const projectsListQuery = () => ({
  queryKey: ["projects-with-totals"],
  queryFn: async (): Promise<ProjectWithTotal[]> => {
    const [{ data: projects, error: pErr }, { data: totals, error: tErr }] = await Promise.all([
      supabase
        .from("projects")
        .select("id, name, location, client_name, start_date, end_date, status, notes, updated_at")
        .order("updated_at", { ascending: false }),
      supabase.from("project_totals").select("project_id, total_cost"),
    ]);
    if (pErr) throw pErr;
    if (tErr) throw tErr;
    const map = new Map((totals ?? []).map((t) => [t.project_id, Number(t.total_cost ?? 0)]));
    return (projects ?? []).map((p) => ({ ...p, total_cost: map.get(p.id) ?? 0 } as ProjectWithTotal));
  },
});

export const Route = createFileRoute("/_authenticated/projects/")({
  component: ProjectsList,
});

function ProjectsList() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"updated" | "name" | "total">("updated");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectRow | null>(null);

  const { data = [], isLoading } = useQuery(projectsListQuery());

  const filtered = data
    .filter(
      (p) =>
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        (p.status ?? "").toLowerCase().includes(search.toLowerCase())
    )
    .sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "total") return b.total_cost - a.total_cost;
      return 0;
    });

  const upsert = useMutation({
    mutationFn: async (vals: Partial<ProjectRow>) => {
      const user = (await supabase.auth.getUser()).data.user;
      if (!user) throw new Error("Not signed in");
      const payload = {
        name: vals.name!,
        location: vals.location ?? null,
        client_name: vals.client_name ?? null,
        start_date: vals.start_date || null,
        end_date: vals.end_date || null,
        status: vals.status || "Ongoing",
        notes: vals.notes ?? null,
      };
      if (editing) {
        const { error } = await supabase.from("projects").update(payload).eq("id", editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("projects").insert({ user_id: user.id, ...payload });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects-with-totals"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      setOpen(false);
      setEditing(null);
      toast.success(editing ? "Project updated" : "Project created");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("projects").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects-with-totals"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success("Project deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    upsert.mutate({
      name: String(fd.get("name") || ""),
      location: String(fd.get("location") || ""),
      client_name: String(fd.get("client") || ""),
      start_date: String(fd.get("start") || ""),
      end_date: String(fd.get("end") || ""),
      status: String(fd.get("status") || "Ongoing"),
      notes: String(fd.get("notes") || ""),
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Your projects</h1>
          <p className="text-sm text-muted-foreground">{data.length} project{data.length === 1 ? "" : "s"}</p>
        </div>
        <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setEditing(null); }}>
          <DialogTrigger asChild>
            <Button onClick={() => setEditing(null)}><Plus className="mr-2 h-4 w-4" /> New project</Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>{editing ? "Edit project" : "New project"}</DialogTitle>
              <DialogDescription>Track materials and labour for this site.</DialogDescription>
            </DialogHeader>
            <ProjectForm initial={editing} onSubmit={onSubmit} pending={upsert.isPending} />
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Search by name or status…" className="pl-8" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select value={sort} onValueChange={(v: typeof sort) => setSort(v)}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="updated">Recently updated</SelectItem>
              <SelectItem value="name">Name</SelectItem>
              <SelectItem value="total">Total cost</SelectItem>
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
              <FolderKanban className="h-10 w-10 text-muted-foreground/40" />
              <p className="text-sm text-muted-foreground">
                {data.length === 0 ? "No projects yet. Create your first project." : "No projects match your search."}
              </p>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {filtered.map((p) => (
                <ProjectCard
                  key={p.id}
                  project={p}
                  onEdit={() => { setEditing(p); setOpen(true); }}
                  onDelete={() => remove.mutate(p.id)}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function ProjectCard({
  project, onEdit, onDelete,
}: { project: ProjectWithTotal; onEdit: () => void; onDelete: () => void }) {
  return (
    <div className="group relative flex flex-col rounded-lg border border-border bg-card p-4 transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Link
            to="/projects/$projectId"
            params={{ projectId: project.id }}
            className="block truncate font-semibold hover:underline"
          >
            {project.name}
          </Link>
          {project.location && <p className="truncate text-xs text-muted-foreground">{project.location}</p>}
        </div>
        <Badge variant="secondary" className="shrink-0">{project.status}</Badge>
      </div>
      <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
        <span>{project.start_date ? formatDate(project.start_date) : "No start date"}</span>
        <span className="font-semibold text-foreground">{formatINR(project.total_cost)}</span>
      </div>
      <div className="mt-3 flex justify-end gap-1 opacity-0 transition-opacity group-hover:opacity-100">
        <Button variant="ghost" size="icon" onClick={onEdit}><Pencil className="h-4 w-4" /></Button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" size="icon"><Trash2 className="h-4 w-4" /></Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete "{project.name}"?</AlertDialogTitle>
              <AlertDialogDescription>All items and labour entries for this project will be permanently removed.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={onDelete}>Delete project</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}

function ProjectForm({
  initial, onSubmit, pending,
}: { initial: ProjectRow | null; onSubmit: (e: React.FormEvent<HTMLFormElement>) => void; pending: boolean }) {
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="space-y-2">
        <Label htmlFor="name">Project name</Label>
        <Input id="name" name="name" required defaultValue={initial?.name} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="location">Location</Label>
          <Input id="location" name="location" defaultValue={initial?.location ?? ""} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="client">Client</Label>
          <Input id="client" name="client" defaultValue={initial?.client_name ?? ""} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="start">Start date</Label>
          <Input id="start" name="start" type="date" defaultValue={initial?.start_date ?? ""} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="end">Expected end</Label>
          <Input id="end" name="end" type="date" defaultValue={initial?.end_date ?? ""} />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="status">Status</Label>
        <Input id="status" name="status" list="statuses" defaultValue={initial?.status ?? "Ongoing"} />
        <datalist id="statuses">
          <option value="Ongoing" />
          <option value="Completed" />
          <option value="On Hold" />
        </datalist>
      </div>
      <div className="space-y-2">
        <Label htmlFor="notes">Notes</Label>
        <Textarea id="notes" name="notes" rows={2} defaultValue={initial?.notes ?? ""} />
      </div>
      <DialogFooter>
        <Button type="submit" disabled={pending}>{initial ? "Save changes" : "Create project"}</Button>
      </DialogFooter>
    </form>
  );
}
