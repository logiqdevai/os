import { useEffect, useMemo, useState } from "react";
import { Check, FolderOpen } from "lucide-react";
import { FolderGlyph } from "@/components/files/files-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ListSkeleton } from "@/components/ui/states";
import { getApiErrorMessage } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import { useFolderTree, useMoveDocument, useMoveFolder, useRenameFolder } from "@/features/files/hooks/use-files";
import type { FolderNode } from "@/features/files/interfaces/files.interfaces";

/** Same rule as the API (`FOLDER_NAME` in api/src/modules/files/dto/folders.dto.ts). */
const FORBIDDEN = /[\\/:*?"<>|]/;
const ROOT = "__root__";

const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

/** Folders in tree order (parents before their children), each with its full path for search and display. */
function useOrderedFolders() {
    const tree = useFolderTree();
    const ordered = useMemo(() => {
        const all = tree.data ?? [];
        const byParent = new Map<string | null, FolderNode[]>();
        all.forEach((f) => { const k = f.parent_folder_id && all.some((x) => x.id === f.parent_folder_id) ? f.parent_folder_id : null; byParent.set(k, [...(byParent.get(k) ?? []), f]); });
        const out: (FolderNode & { label: string; level: number })[] = [];
        const walk = (parent: string | null, prefix: string, level: number) => {
            for (const f of byParent.get(parent) ?? []) {
                const label = prefix ? `${prefix} / ${f.name}` : f.name;
                out.push({ ...f, label, level });
                walk(f.id, label, level + 1);
            }
        };
        walk(null, "", 0);
        return out;
    }, [tree.data]);
    return { tree, ordered };
}

interface PickerProps {
    /** Chosen destination (null = top level). */
    value: string | null | undefined;
    onChange: (id: string | null) => void;
    /** Ids that cannot be chosen, with the reason shown next to them. */
    disabledReason: (id: string | null) => string | null;
}

/** Searchable folder picker (top level + every visible folder, indented as a tree). */
function FolderPicker({ value, onChange, disabledReason }: PickerProps) {
    const { tree, ordered } = useOrderedFolders();
    if (tree.isPending) return <ListSkeleton rows={5} className="p-0" />;
    if (tree.error) return <p className="text-xs text-danger">{getApiErrorMessage(tree.error)}</p>;
    const rootReason = disabledReason(null);
    return (
        <Command className="rounded-md border border-border">
            <CommandInput placeholder="Search folders…" />
            <CommandList className="max-h-72">
                <CommandEmpty>No folder found</CommandEmpty>
                <CommandGroup>
                    <CommandItem value={`${ROOT} All files top level`} disabled={!!rootReason} onSelect={() => onChange(null)}>
                        <FolderOpen className="text-muted-foreground" />
                        <span className="min-w-0 flex-1 truncate">All files (top level)</span>
                        {rootReason ? <span className="text-xs text-muted-foreground">{rootReason}</span> : <Check className={cn(value === null ? "opacity-100" : "opacity-0")} />}
                    </CommandItem>
                    {ordered.map((f) => {
                        const reason = disabledReason(f.id);
                        return (
                            <CommandItem key={f.id} value={`${f.label} ${f.id}`} disabled={!!reason} onSelect={() => onChange(f.id)} style={{ paddingLeft: 8 + (f.level + 1) * 12 }} title={f.label}>
                                <FolderGlyph folder={f} className={cn(!f.is_system && !f.color && "text-muted-foreground")} />
                                <span className="min-w-0 flex-1 truncate">{f.name}</span>
                                {reason ? <span className="shrink-0 text-xs text-muted-foreground">{reason}</span> : <Check className={cn(value === f.id ? "opacity-100" : "opacity-0")} />}
                            </CommandItem>
                        );
                    })}
                </CommandGroup>
            </CommandList>
        </Command>
    );
}

export interface FolderRef { id: string; name: string; parent_folder_id: string | null }

/**
 * Rename a folder (17 §7). Names are unique (case-insensitive) within the parent; the clash is caught here from the tree
 * and again by the API (409 folder_conflict). System folders cannot be renamed.
 * @perm documents.folders.manage · @api PATCH /files/folders/:id · @mcp documents_folders_update · @audit folder.updated
 */
export function RenameFolderDialog({ folder, onOpenChange }: { folder: FolderRef | null; onOpenChange: (o: boolean) => void }) {
    const rename = useRenameFolder();
    const { tree } = useOrderedFolders();
    const [name, setName] = useState("");
    const [error, setError] = useState<string | null>(null);
    const folderId = folder?.id;
    const folderName = folder?.name;
    useEffect(() => { if (folderId) { setName(folderName ?? ""); setError(null); } }, [folderId, folderName]);
    const trimmed = name.trim();
    const clash = !!folder && (tree.data ?? []).some((f) => f.id !== folder.id && f.parent_folder_id === folder.parent_folder_id && sameName(f.name, trimmed));
    const invalid = !trimmed ? null : FORBIDDEN.test(trimmed) ? 'Folder names cannot contain \\ / : * ? " < > |' : clash ? "A folder with this name already exists here" : null;
    const unchanged = !!folder && trimmed === folder.name;
    const submit = () => {
        if (!folder || !trimmed || invalid || unchanged) return;
        setError(null);
        rename.mutate({ id: folder.id, name: trimmed }, { onSuccess: () => onOpenChange(false), onError: (e) => setError(getApiErrorMessage(e)) });
    };
    return (
        <Dialog open={!!folder} onOpenChange={(o) => !rename.isPending && onOpenChange(o)}>
            <DialogContent className="sm:max-w-sm">
                <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="space-y-4">
                    <DialogHeader><DialogTitle>Rename folder</DialogTitle><DialogDescription>Files and links inside the folder stay where they are.</DialogDescription></DialogHeader>
                    <div className="space-y-1.5">
                        <Label htmlFor="rename-folder">Name</Label>
                        <Input id="rename-folder" autoFocus value={name} onChange={(e) => { setName(e.target.value); setError(null); }} maxLength={120} aria-invalid={!!(invalid || error)} onFocus={(e) => e.currentTarget.select()} />
                        {(invalid || error) && <p className="text-xs text-danger">{invalid ?? error}</p>}
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={rename.isPending}>Cancel</Button>
                        <Button type="submit" loading={rename.isPending} disabled={!trimmed || !!invalid || unchanged}>Rename</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

/**
 * Move a folder with everything inside it (17 §7). The folder itself and its subfolders cannot be chosen, nor its current
 * parent, nor a folder that already holds a folder with the same name.
 * @perm documents.folders.manage · @api POST /files/folders/:id/move · @mcp documents_folders_move · @audit folder.moved
 */
export function MoveFolderDialog({ folder, onOpenChange, onMoved }: { folder: FolderRef | null; onOpenChange: (o: boolean) => void; onMoved?: () => void }) {
    const move = useMoveFolder();
    const { tree } = useOrderedFolders();
    const [target, setTarget] = useState<string | null | undefined>(undefined);
    const [error, setError] = useState<string | null>(null);
    const folderId = folder?.id;
    useEffect(() => { setTarget(undefined); setError(null); }, [folderId]);
    const all = tree.data ?? [];
    const self = folder ? all.find((f) => f.id === folder.id) : undefined;
    const subtreePrefix = self ? `${self.path || "/"}${self.id}/` : null;
    const disabledReason = (id: string | null) => {
        if (!folder) return null;
        if (id === folder.id) return "This folder";
        const node = id ? all.find((f) => f.id === id) : undefined;
        if (node && subtreePrefix && `${node.path || "/"}`.startsWith(subtreePrefix)) return "Inside this folder";
        if (id === folder.parent_folder_id) return "Current location";
        if (all.some((f) => f.parent_folder_id === id && f.id !== folder.id && sameName(f.name, folder.name))) return "Name taken";
        return null;
    };
    const destination = target === undefined ? null : target === null ? "All files" : all.find((f) => f.id === target)?.name;
    const submit = () => {
        if (!folder || target === undefined) return;
        setError(null);
        move.mutate({ id: folder.id, parent_folder_id: target }, { onSuccess: () => { onOpenChange(false); onMoved?.(); }, onError: (e) => setError(getApiErrorMessage(e)) });
    };
    return (
        <Dialog open={!!folder} onOpenChange={(o) => !move.isPending && onOpenChange(o)}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader><DialogTitle>Move “{folder?.name}”</DialogTitle><DialogDescription>Its subfolders and files move with it.</DialogDescription></DialogHeader>
                <FolderPicker value={target} onChange={(v) => { setTarget(v); setError(null); }} disabledReason={disabledReason} />
                {error && <p className="text-xs text-danger">{error}</p>}
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={move.isPending}>Cancel</Button>
                    <Button onClick={submit} loading={move.isPending} disabled={target === undefined}>{destination ? `Move to ${destination}` : "Move"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/**
 * Move a file to another folder (17 §7). The current folder cannot be chosen.
 * @perm documents.documents.update · @api POST /files/documents/:id/move · @mcp documents_documents_move · @audit document.moved
 */
export function MoveDocumentDialog({ document, onOpenChange }: { document: { id: string; title: string; folder_id: string | null } | null; onOpenChange: (o: boolean) => void }) {
    const move = useMoveDocument();
    const { tree } = useOrderedFolders();
    const [target, setTarget] = useState<string | null | undefined>(undefined);
    const documentId = document?.id;
    useEffect(() => { setTarget(undefined); }, [documentId]);
    const destination = target === undefined ? null : target === null ? "All files" : tree.data?.find((f) => f.id === target)?.name;
    const submit = () => {
        if (!document || target === undefined) return;
        move.mutate({ id: document.id, folder_id: target });
        onOpenChange(false);
    };
    return (
        <Dialog open={!!document} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader><DialogTitle>Move “{document?.title}”</DialogTitle><DialogDescription>Choose the folder the file goes to. Shares and links keep working.</DialogDescription></DialogHeader>
                <FolderPicker value={target} onChange={setTarget} disabledReason={(id) => (document && id === document.folder_id ? "Current location" : null)} />
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button onClick={submit} disabled={target === undefined}>{destination ? `Move to ${destination}` : "Move"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
