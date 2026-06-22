import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
import { ArrowLeft, Plus, Pencil, Trash2, Download, FileText, FileSpreadsheet } from "lucide-react";
import { formatINR, formatDate } from "@/lib/format";
import { itemsLibraryQuery } from "@/components/items-library";
import { labourLibraryQuery } from "@/components/labour-library";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { exportProjectPDF, exportProjectXLSX } from "@/lib/export-project";

type ItemEntry = {
  id: string;
  item_name: string;
  category: string | null;
  unit: string | null;
  quantity: number;
  unit_cost: number;
  line_total: number;
};
type LabourEntry = {
  id: string;
  role_name: string;
  num_workers: number;
  duration: number;
  rate_type: string;
  rate: number;
  line_total: number;
};

const projectQuery = (id: string) => ({
  queryKey: ["project", id],
  queryFn: async () => {
    const [proj, items, labour] = await Promise.all([
      supabase.from("projects").select("*").eq("id", id).single(),
      supabase
        .from("project_items")
        .select("id, item_name, category, unit, quantity, unit_cost, line_total")
        .eq("project_id", id)
        .order("created_at"),
      supabase
        .from("project_labour")
        .select("id, role_name, num_workers, duration, rate_type, rate, line_total")
        .eq("project_id", id)
        .order("created_at"),
    ]);
    if (proj.error) throw proj.error;
    if (items.error) throw items.error;
    if (labour.error) throw labour.error;
    return {
      project: proj.data,
      items: (items.data ?? []) as ItemEntry[],
      labour: (labour.data ?? []) as LabourEntry[],
    };
  },
});

export const Route = createFileRoute("/_authenticated/projects/$projectId")({
  component: ProjectDetail,
});

function ProjectDetail() {
  const { projectId } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data, isLoading, isError } = useQuery(projectQuery(projectId));

  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("projects").delete().eq("id", projectId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects-with-totals"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success("Project deleted");
      navigate({ to: "/projects" });
    },
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (isError || !data) return <p className="text-sm text-destructive">Project not found.</p>;

  const { project, items, labour } = data;
  const itemsTotal = items.reduce((s, i) => s + Number(i.line_total ?? 0), 0);
  const labourTotal = labour.reduce((s, i) => s + Number(i.line_total ?? 0), 0);
  const totalCost = itemsTotal + labourTotal;

  return (
    <div className="space-y-4">
      <div>
        <Link to="/projects" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> All projects
        </Link>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold">{project.name}</h1>
            <Badge variant="secondary">{project.status}</Badge>
          </div>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            {project.location && <span>{project.location}</span>}
            {project.client_name && <span>Client: {project.client_name}</span>}
            <span>
              {formatDate(project.start_date)} – {formatDate(project.end_date)}
            </span>
          </div>
          {project.notes && <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{project.notes}</p>}
        </div>
        <div className="flex gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline"><Download className="mr-2 h-4 w-4" /> Export</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => exportProjectPDF(project, items, labour)}>
                <FileText className="mr-2 h-4 w-4" /> PDF report
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => exportProjectXLSX(project, items, labour)}>
                <FileSpreadsheet className="mr-2 h-4 w-4" /> Excel workbook
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <EditProjectButton project={project} />
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" size="icon"><Trash2 className="h-4 w-4" /></Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete this project?</AlertDialogTitle>
                <AlertDialogDescription>All items and labour entries will be permanently removed.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => remove.mutate()}>Delete</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      <div className="sticky top-0 z-10 grid grid-cols-3 gap-3 rounded-lg border border-border bg-card/95 p-4 shadow-sm backdrop-blur">
        <Stat label="Materials" value={formatINR(itemsTotal)} />
        <Stat label="Labour" value={formatINR(labourTotal)} />
        <Stat label="Project total" value={formatINR(totalCost)} highlight />
      </div>

      <Tabs defaultValue="items">
        <TabsList>
          <TabsTrigger value="items">Items ({items.length})</TabsTrigger>
          <TabsTrigger value="labour">Labour ({labour.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="items"><ItemsSection projectId={projectId} items={items} /></TabsContent>
        <TabsContent value="labour"><LabourSection projectId={projectId} labour={labour} /></TabsContent>
      </Tabs>
    </div>
  );
}

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={"mt-1 text-xl font-semibold " + (highlight ? "text-primary" : "")}>{value}</div>
    </div>
  );
}

function EditProjectButton({ project }: { project: any }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const update = useMutation({
    mutationFn: async (vals: any) => {
      const { error } = await supabase.from("projects").update(vals).eq("id", project.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["project", project.id] });
      qc.invalidateQueries({ queryKey: ["projects-with-totals"] });
      setOpen(false);
      toast.success("Project updated");
    },
  });
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    update.mutate({
      name: String(fd.get("name") || ""),
      location: String(fd.get("location") || "") || null,
      client_name: String(fd.get("client") || "") || null,
      start_date: String(fd.get("start") || "") || null,
      end_date: String(fd.get("end") || "") || null,
      status: String(fd.get("status") || "Ongoing"),
      notes: String(fd.get("notes") || "") || null,
    });
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline"><Pencil className="mr-2 h-4 w-4" /> Edit info</Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit project</DialogTitle>
          <DialogDescription>Update project information.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-3">
          <div className="space-y-2"><Label htmlFor="name">Name</Label><Input id="name" name="name" required defaultValue={project.name} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2"><Label htmlFor="location">Location</Label><Input id="location" name="location" defaultValue={project.location ?? ""} /></div>
            <div className="space-y-2"><Label htmlFor="client">Client</Label><Input id="client" name="client" defaultValue={project.client_name ?? ""} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2"><Label htmlFor="start">Start date</Label><Input id="start" name="start" type="date" defaultValue={project.start_date ?? ""} /></div>
            <div className="space-y-2"><Label htmlFor="end">End date</Label><Input id="end" name="end" type="date" defaultValue={project.end_date ?? ""} /></div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="status">Status</Label>
            <Input id="status" name="status" list="statuses-edit" defaultValue={project.status} />
            <datalist id="statuses-edit">
              <option value="Ongoing" /><option value="Completed" /><option value="On Hold" />
            </datalist>
          </div>
          <div className="space-y-2"><Label htmlFor="notes">Notes</Label><Input id="notes" name="notes" defaultValue={project.notes ?? ""} /></div>
          <DialogFooter><Button type="submit" disabled={update.isPending}>Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ItemsSection({ projectId, items }: { projectId: string; items: ItemEntry[] }) {
  const qc = useQueryClient();
  const { data: library = [] } = useQuery(itemsLibraryQuery());
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ItemEntry | null>(null);
  const [form, setForm] = useState({ item_name: "", category: "", unit: "", quantity: "", unit_cost: "" });

  function openFor(row: ItemEntry | null) {
    setEditing(row);
    setForm({
      item_name: row?.item_name ?? "",
      category: row?.category ?? "",
      unit: row?.unit ?? "",
      quantity: row ? String(row.quantity) : "",
      unit_cost: row ? String(row.unit_cost) : "",
    });
    setOpen(true);
  }

  function applyLibrary(libId: string) {
    const item = library.find((l) => l.id === libId);
    if (!item) return;
    setForm((f) => ({
      ...f,
      item_name: item.name,
      category: item.category ?? "",
      unit: item.unit ?? "",
      unit_cost: String(item.standard_unit_cost ?? ""),
    }));
  }

  const save = useMutation({
    mutationFn: async () => {
      const user = (await supabase.auth.getUser()).data.user;
      if (!user) throw new Error("Not signed in");
      const payload = {
        item_name: form.item_name,
        category: form.category || null,
        unit: form.unit || null,
        quantity: Number(form.quantity || 0),
        unit_cost: Number(form.unit_cost || 0),
      };
      if (editing) {
        const { error } = await supabase.from("project_items").update(payload).eq("id", editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("project_items")
          .insert({ project_id: projectId, user_id: user.id, ...payload });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["project", projectId] });
      qc.invalidateQueries({ queryKey: ["projects-with-totals"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      setOpen(false);
      setEditing(null);
      toast.success(editing ? "Item updated" : "Item added");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("project_items").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["project", projectId] });
      qc.invalidateQueries({ queryKey: ["projects-with-totals"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success("Item removed");
    },
  });

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Materials</CardTitle>
        <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setEditing(null); }}>
          <DialogTrigger asChild><Button onClick={() => openFor(null)}><Plus className="mr-2 h-4 w-4" /> Add item</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editing ? "Edit material" : "Add material"}</DialogTitle>
              <DialogDescription>Quantity × unit cost = line total.</DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              {!editing && library.length > 0 && (
                <div className="space-y-2">
                  <Label>Pick from library (optional)</Label>
                  <Select onValueChange={applyLibrary}>
                    <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                    <SelectContent>
                      {library.map((l) => (
                        <SelectItem key={l.id} value={l.id}>
                          {l.name} {l.unit ? `(${l.unit})` : ""} — {formatINR(l.standard_unit_cost)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="iname">Item</Label>
                <Input id="iname" value={form.item_name} onChange={(e) => setForm({ ...form, item_name: e.target.value })} required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2"><Label>Category</Label><Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></div>
                <div className="space-y-2"><Label>Unit</Label><Input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>Quantity</Label>
                  <Input type="number" min={0} step="0.01" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Unit cost (₹)</Label>
                  <Input type="number" min={0} step="0.01" value={form.unit_cost} onChange={(e) => setForm({ ...form, unit_cost: e.target.value })} />
                </div>
              </div>
              <div className="rounded-md bg-muted px-3 py-2 text-sm">
                Line total: <span className="font-semibold">{formatINR(Number(form.quantity || 0) * Number(form.unit_cost || 0))}</span>
              </div>
            </div>
            <DialogFooter>
              <Button onClick={() => save.mutate()} disabled={save.isPending || !form.item_name}>{editing ? "Save" : "Add"}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No materials added yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead>Unit</TableHead>
                  <TableHead className="text-right">Unit cost</TableHead>
                  <TableHead className="text-right">Line total</TableHead>
                  <TableHead className="w-20"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-medium">{row.item_name}</TableCell>
                    <TableCell>{row.category ?? "—"}</TableCell>
                    <TableCell className="text-right">{Number(row.quantity)}</TableCell>
                    <TableCell>{row.unit ?? "—"}</TableCell>
                    <TableCell className="text-right">{formatINR(row.unit_cost)}</TableCell>
                    <TableCell className="text-right font-semibold">{formatINR(row.line_total)}</TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" onClick={() => openFor(row)}><Pencil className="h-4 w-4" /></Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild><Button variant="ghost" size="icon"><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Remove this item?</AlertDialogTitle>
                              <AlertDialogDescription>This will update the project total.</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => remove.mutate(row.id)}>Remove</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function LabourSection({ projectId, labour }: { projectId: string; labour: LabourEntry[] }) {
  const qc = useQueryClient();
  const { data: library = [] } = useQuery(labourLibraryQuery());
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<LabourEntry | null>(null);
  const [form, setForm] = useState({ role_name: "", num_workers: "1", duration: "", rate_type: "per day", rate: "" });

  function openFor(row: LabourEntry | null) {
    setEditing(row);
    setForm({
      role_name: row?.role_name ?? "",
      num_workers: row ? String(row.num_workers) : "1",
      duration: row ? String(row.duration) : "",
      rate_type: row?.rate_type ?? "per day",
      rate: row ? String(row.rate) : "",
    });
    setOpen(true);
  }

  function applyLibrary(libId: string) {
    const item = library.find((l) => l.id === libId);
    if (!item) return;
    setForm((f) => ({
      ...f,
      role_name: item.role_name,
      rate_type: item.rate_type,
      rate: String(item.standard_rate ?? ""),
    }));
  }

  const save = useMutation({
    mutationFn: async () => {
      const user = (await supabase.auth.getUser()).data.user;
      if (!user) throw new Error("Not signed in");
      const payload = {
        role_name: form.role_name,
        num_workers: Math.max(1, Number(form.num_workers || 1)),
        duration: Number(form.duration || 0),
        rate_type: form.rate_type,
        rate: Number(form.rate || 0),
      };
      if (editing) {
        const { error } = await supabase.from("project_labour").update(payload).eq("id", editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("project_labour")
          .insert({ project_id: projectId, user_id: user.id, ...payload });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["project", projectId] });
      qc.invalidateQueries({ queryKey: ["projects-with-totals"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      setOpen(false);
      setEditing(null);
      toast.success(editing ? "Labour updated" : "Labour added");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("project_labour").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["project", projectId] });
      qc.invalidateQueries({ queryKey: ["projects-with-totals"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success("Labour entry removed");
    },
  });

  const preview = Math.max(1, Number(form.num_workers || 1)) * Number(form.duration || 0) * Number(form.rate || 0);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Labour</CardTitle>
        <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setEditing(null); }}>
          <DialogTrigger asChild><Button onClick={() => openFor(null)}><Plus className="mr-2 h-4 w-4" /> Add labour</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editing ? "Edit labour" : "Add labour"}</DialogTitle>
              <DialogDescription>Workers × duration × rate = line total.</DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              {!editing && library.length > 0 && (
                <div className="space-y-2">
                  <Label>Pick from library (optional)</Label>
                  <Select onValueChange={applyLibrary}>
                    <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                    <SelectContent>
                      {library.map((l) => (
                        <SelectItem key={l.id} value={l.id}>
                          {l.role_name} — {formatINR(l.standard_rate)} {l.rate_type}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="space-y-2">
                <Label>Role / designation</Label>
                <Input value={form.role_name} onChange={(e) => setForm({ ...form, role_name: e.target.value })} required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label># Workers</Label>
                  <Input type="number" min={1} step={1} value={form.num_workers} onChange={(e) => setForm({ ...form, num_workers: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Days / hours</Label>
                  <Input type="number" min={0} step="0.01" value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>Rate type</Label>
                  <Select value={form.rate_type} onValueChange={(v) => setForm({ ...form, rate_type: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="per day">Per day</SelectItem>
                      <SelectItem value="per hour">Per hour</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Rate (₹)</Label>
                  <Input type="number" min={0} step="0.01" value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} />
                </div>
              </div>
              <div className="rounded-md bg-muted px-3 py-2 text-sm">
                Line total: <span className="font-semibold">{formatINR(preview)}</span>
              </div>
            </div>
            <DialogFooter>
              <Button onClick={() => save.mutate()} disabled={save.isPending || !form.role_name}>{editing ? "Save" : "Add"}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {labour.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No labour entries yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Role</TableHead>
                  <TableHead className="text-right">Workers</TableHead>
                  <TableHead className="text-right">Duration</TableHead>
                  <TableHead>Rate type</TableHead>
                  <TableHead className="text-right">Rate</TableHead>
                  <TableHead className="text-right">Line total</TableHead>
                  <TableHead className="w-20"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {labour.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-medium">{row.role_name}</TableCell>
                    <TableCell className="text-right">{row.num_workers}</TableCell>
                    <TableCell className="text-right">{Number(row.duration)}</TableCell>
                    <TableCell className="capitalize">{row.rate_type}</TableCell>
                    <TableCell className="text-right">{formatINR(row.rate)}</TableCell>
                    <TableCell className="text-right font-semibold">{formatINR(row.line_total)}</TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" onClick={() => openFor(row)}><Pencil className="h-4 w-4" /></Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild><Button variant="ghost" size="icon"><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Remove this labour entry?</AlertDialogTitle>
                              <AlertDialogDescription>This will update the project total.</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => remove.mutate(row.id)}>Remove</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
