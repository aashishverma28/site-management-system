import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Pencil, Trash2, Search } from "lucide-react";
import { formatINR } from "@/lib/format";

type LabourRow = {
  id: string;
  role_name: string;
  rate_type: string;
  standard_rate: number;
};

export function labourLibraryQuery() {
  return {
    queryKey: ["labour_library"],
    queryFn: async (): Promise<LabourRow[]> => {
      const { data, error } = await supabase
        .from("labour_library")
        .select("id, role_name, rate_type, standard_rate")
        .order("role_name");
      if (error) throw error;
      return data as LabourRow[];
    },
  };
}

export function LabourLibrary() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<LabourRow | null>(null);
  const [open, setOpen] = useState(false);
  const [rateType, setRateType] = useState("per day");

  const { data = [], isLoading } = useQuery(labourLibraryQuery());

  const filtered = data.filter((i) =>
    i.role_name.toLowerCase().includes(search.toLowerCase())
  );

  const upsert = useMutation({
    mutationFn: async (vals: Partial<LabourRow>) => {
      const user = (await supabase.auth.getUser()).data.user;
      if (!user) throw new Error("Not signed in");
      const payload = {
        role_name: vals.role_name!,
        rate_type: vals.rate_type!,
        standard_rate: Number(vals.standard_rate ?? 0),
      };
      if (editing) {
        const { error } = await supabase.from("labour_library").update(payload).eq("id", editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("labour_library").insert({ user_id: user.id, ...payload });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["labour_library"] });
      setOpen(false);
      setEditing(null);
      toast.success(editing ? "Updated" : "Added");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("labour_library").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["labour_library"] });
      toast.success("Removed");
    },
  });

  function openFor(row: LabourRow | null) {
    setEditing(row);
    setRateType(row?.rate_type ?? "per day");
    setOpen(true);
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    upsert.mutate({
      role_name: String(fd.get("role") || ""),
      rate_type: rateType,
      standard_rate: Number(fd.get("rate") || 0),
    });
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <CardTitle>Labour rates library</CardTitle>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Search…" className="w-44 pl-8" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setEditing(null); }}>
            <DialogTrigger asChild>
              <Button onClick={() => openFor(null)}><Plus className="mr-2 h-4 w-4" /> Add role</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editing ? "Edit labour role" : "New labour role"}</DialogTitle>
                <DialogDescription>Reusable labour rate for projects.</DialogDescription>
              </DialogHeader>
              <form onSubmit={onSubmit} className="space-y-3">
                <div className="space-y-2">
                  <Label htmlFor="role">Role / designation</Label>
                  <Input id="role" name="role" required defaultValue={editing?.role_name} placeholder="Mason, Carpenter…" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>Rate type</Label>
                    <Select value={rateType} onValueChange={setRateType}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="per day">Per day</SelectItem>
                        <SelectItem value="per hour">Per hour</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="rate">Standard rate (₹)</Label>
                    <Input id="rate" name="rate" type="number" min={0} step="0.01" required defaultValue={editing?.standard_rate ?? 0} />
                  </div>
                </div>
                <DialogFooter>
                  <Button type="submit" disabled={upsert.isPending}>{editing ? "Save" : "Add"}</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : filtered.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {data.length === 0 ? "No labour roles yet. Add one to get started." : "No matches."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Role</TableHead>
                  <TableHead>Rate type</TableHead>
                  <TableHead className="text-right">Standard rate</TableHead>
                  <TableHead className="w-24"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-medium">{row.role_name}</TableCell>
                    <TableCell className="capitalize">{row.rate_type}</TableCell>
                    <TableCell className="text-right">{formatINR(row.standard_rate)}</TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" onClick={() => openFor(row)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="icon"><Trash2 className="h-4 w-4" /></Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete role?</AlertDialogTitle>
                              <AlertDialogDescription>Existing project labour entries are unaffected.</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => remove.mutate(row.id)}>Delete</AlertDialogAction>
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
