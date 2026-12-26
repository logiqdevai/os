import { useState } from "react";
import { Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ColorBadge, ColorPicker } from "@/components/ui/color-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";

export interface ManagedTag {
    id: string;
    name: string;
    color: string | null;
    usage: number;
}

export interface TagValues {
    name: string;
    color: string;
}

interface TagsManagerProps {
    tags: ManagedTag[] | undefined;
    loading?: boolean;
    error?: unknown;
    onRetry?: () => void;
    /** Short sentence above the list (what these tags are for). */
    description?: string;
    /** Create: call `done()` once the tag exists so the dialog closes. */
    onCreate: (values: TagValues, done: () => void) => void;
    creating?: boolean;
    /** Edit is expected to be optimistic: the dialog closes at once. */
    onUpdate: (id: string, values: TagValues) => void;
    /** Called after the person confirmed. */
    onDelete: (id: string) => void;
}

/**
 * Presentational tag vocabulary manager (list + new/edit dialog + delete confirmation). Pages pass the data and
 * mutations (CRM settings, project settings…). Deleting always goes through the shared ConfirmationDialog.
 */
export function TagsManager({ tags, loading, error, onRetry, description, onCreate, creating, onUpdate, onDelete }: TagsManagerProps) {
    const [editing, setEditing] = useState<ManagedTag | null>(null);
    const [open, setOpen] = useState(false);
    const [deleting, setDeleting] = useState<ManagedTag | null>(null);
    const [name, setName] = useState("");
    const [color, setColor] = useState("neutral");
    const [touched, setTouched] = useState(false);

    const openDialog = (t: ManagedTag | null) => {
        setEditing(t);
        setName(t?.name ?? "");
        setColor(t?.color ?? "neutral");
        setTouched(false);
        setOpen(true);
    };
    const close = () => { setOpen(false); setEditing(null); };
    const trimmed = name.trim();
    const invalid = !trimmed || trimmed.length > 60;
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        setTouched(true);
        if (invalid) return;
        const values = { name: trimmed, color };
        if (editing) { onUpdate(editing.id, values); close(); }
        else onCreate(values, close);
    };

    return (
        <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                {description ? <p className="text-[13px] text-muted-foreground">{description}</p> : <span />}
                <Button size="sm" onClick={() => openDialog(null)}><Plus /> New tag</Button>
            </div>
            <div className="rounded-lg border border-border bg-card">
                {loading && !tags ? <ListSkeleton /> : error && !tags ? <ErrorState error={error} onRetry={onRetry} /> : !tags?.length ? (
                    <EmptyState compact icon={Tags} title="No tags yet" description="Create tags to label and filter records." />
                ) : (
                    <ul className="divide-y divide-border-soft">
                        {tags.map((t) => (
                            <li key={t.id} className="flex items-center gap-2 px-3 py-2">
                                <div className="flex min-w-0 flex-1 items-center gap-2">
                                    <ColorBadge color={t.color}>{t.name}</ColorBadge>
                                    <span className="text-xs text-muted-foreground">{t.usage} record{t.usage === 1 ? "" : "s"}</span>
                                </div>
                                <Button variant="ghost" size="icon-sm" aria-label={`Edit ${t.name}`} onClick={() => openDialog(t)}><Pencil /></Button>
                                <Button variant="ghost" size="icon-sm" aria-label={`Delete ${t.name}`} onClick={() => setDeleting(t)}><Trash2 /></Button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
            <Dialog open={open} onOpenChange={(o) => !o && !creating && close()}>
                <DialogContent className="sm:max-w-sm">
                    <form onSubmit={submit} className="space-y-3">
                        <DialogHeader><DialogTitle>{editing ? "Edit tag" : "New tag"}</DialogTitle><DialogDescription>Tags help filter and group records.</DialogDescription></DialogHeader>
                        <div className="space-y-1.5">
                            <Label htmlFor="tag-name">Name</Label>
                            <Input id="tag-name" autoFocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} aria-invalid={touched && invalid} />
                            {touched && invalid && <p className="text-xs text-destructive">Enter a name</p>}
                        </div>
                        <div className="space-y-1.5">
                            <Label>Color</Label>
                            <ColorPicker label="Color" value={color} onChange={setColor} />
                        </div>
                        <DialogFooter>
                            <Button type="button" variant="ghost" onClick={close} disabled={creating}>Cancel</Button>
                            <Button type="submit" loading={creating}>{editing ? "Save" : "Create tag"}</Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
            <ConfirmationDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                title={`Delete tag ${deleting?.name}?`}
                description={deleting?.usage ? `It is removed from the ${deleting.usage} record${deleting.usage === 1 ? "" : "s"} that have it. This cannot be undone.` : "This cannot be undone."}
                confirmText="Delete"
                variant="destructive"
                onConfirm={() => { if (deleting) onDelete(deleting.id); setDeleting(null); }}
            />
        </div>
    );
}
