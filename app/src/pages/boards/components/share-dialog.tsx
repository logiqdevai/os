import { useState } from "react";
import { Building2, Check, GitBranch, Link2, Loader2, Lock, Search, Users, X } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { personName } from "@/lib/format";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useToast } from "@/hooks/use-toast";
import { BoardGeneralAccessFormOptions, BoardRoleFormOptions, BoardShareRoleFormOptions } from "@/config/constants/dropdowns/boards/boards.options";
import { useAddShare, useBoardAccessRequests, useBoardDirectory, useBoardShares, useDecideAccessRequest, useRemoveShare, useSetGeneralAccess, useUpdateShare } from "@/features/boards/hooks/use-boards";
import type { BoardDetail, BoardGeneralAccess, BoardPrincipalType, BoardRole, BoardShareRole } from "@/features/boards/interfaces/boards.interfaces";

type Candidate = { type: BoardPrincipalType; id: string; name: string; hint: string; person?: Parameters<typeof MemberAvatar>[0]["person"] };

/**
 * Share a board (21 §12): add members, teams, branches or projects with a role; change general access (only people with
 * access / everyone in the organization); answer access requests; copy the link (works only for people with access).
 * @perm boards.boards.share + OWNER (or EDITOR when "Editors can share")
 * @api GET/POST/PATCH/DELETE /boards/:id/shares · PUT /boards/:id/general-access · /boards/:id/access-requests
 * @mcp boards_shares_list · boards_shares_create · boards_shares_delete · boards_access_update
 */
export function ShareDialog({ board, open, onOpenChange }: { board: BoardDetail; open: boolean; onOpenChange: (open: boolean) => void }) {
    const { toast } = useToast();
    const caps = board.capabilities;
    const shares = useBoardShares(board.id, open);
    const requests = useBoardAccessRequests(board.id, open && caps.can_share);
    const [q, setQ] = useState("");
    const debounced = useDebouncedValue(q, 200);
    // The organization's people (and teams, branches, projects) are listed right away; typing narrows the list.
    const directory = useBoardDirectory(debounced, open && caps.can_share);
    const [picked, setPicked] = useState<Map<string, Candidate>>(new Map());
    const [role, setRole] = useState<BoardShareRole>("EDITOR");
    const add = useAddShare();
    const update = useUpdateShare();
    const remove = useRemoveShare();
    const general = useSetGeneralAccess();
    const decide = useDecideAccessRequest();
    const [copied, setCopied] = useState(false);

    const existing = new Set((shares.data?.shares ?? []).map((s) => `${s.principal_type}:${s.principal_id}`));
    const candidates: Candidate[] = [
        ...(directory.data?.members ?? []).filter((m) => m.id !== board.owner?.id).map((m) => ({ type: "MEMBER" as const, id: m.id, name: personName(m.user), hint: m.user.email, person: m.user })),
        ...(directory.data?.teams ?? []).map((t) => ({ type: "TEAM" as const, id: t.id, name: t.name, hint: "Team" })),
        ...(directory.data?.branches ?? []).map((t) => ({ type: "BRANCH" as const, id: t.id, name: t.name, hint: "Branch" })),
        ...(directory.data?.projects ?? []).map((t) => ({ type: "PROJECT" as const, id: t.id, name: t.name, hint: "Project members" })),
    ].filter((c) => !existing.has(`${c.type}:${c.id}`));
    const keyOf = (c: Candidate) => `${c.type}:${c.id}`;
    const toggle = (c: Candidate) => setPicked((m) => { const n = new Map(m); if (n.has(keyOf(c))) n.delete(keyOf(c)); else n.set(keyOf(c), c); return n; });
    const shareSelected = async () => {
        const list = [...picked.values()];
        for (const c of list) await add.mutateAsync({ id: board.id, principal_type: c.type, principal_id: c.id, role });
        setPicked(new Map());
        setQ("");
        toast({ title: list.length === 1 ? `Shared with ${list[0].name}` : `Shared with ${list.length} people and groups` });
    };
    const groups: { label: string; items: Candidate[] }[] = [
        { label: "People", items: candidates.filter((c) => c.type === "MEMBER") },
        { label: "Teams", items: candidates.filter((c) => c.type === "TEAM") },
        { label: "Branches", items: candidates.filter((c) => c.type === "BRANCH") },
        { label: "Projects", items: candidates.filter((c) => c.type === "PROJECT") },
    ].filter((g) => g.items.length > 0);

    const copyLink = async () => {
        await navigator.clipboard.writeText(`${window.location.origin}/boards/${board.id}`);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    };
    const generalAccess = shares.data?.general_access ?? board.general_access;
    const generalRole = shares.data?.general_access_role ?? board.general_access_role;
    const canChangeGeneral = caps.can_manage;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Share “{board.title}”</DialogTitle>
                    <DialogDescription>Only people in your organization can open boards. Guests see a board only when it is shared with them.</DialogDescription>
                </DialogHeader>

                {caps.can_share && (
                    <div className="space-y-2">
                        <div className="flex gap-2">
                            <div className="relative flex-1">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people, teams, branches, projects" className="pl-8" aria-label="Search people to share with" />
                            </div>
                            <Select value={role} onValueChange={(v) => setRole(v as BoardShareRole)}>
                                <SelectTrigger className="w-36" aria-label="Role for new people"><SelectValue /></SelectTrigger>
                                <SelectContent>{BoardShareRoleFormOptions.filter((o) => caps.can_manage || o.id !== "EDITOR" || caps.role === "EDITOR").map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                        <div className="max-h-64 overflow-y-auto rounded-md border" role="listbox" aria-multiselectable="true" aria-label="People and groups">
                            {directory.isPending ? <div className="space-y-2 p-2"><Skeleton className="h-8" /><Skeleton className="h-8" /><Skeleton className="h-8" /></div> : groups.length === 0 ? (
                                <div className="p-3 text-sm text-muted-foreground">{q ? "No one found." : "Everyone already has access."}</div>
                            ) : groups.map((g) => (
                                <div key={g.label}>
                                    <div className="sticky top-0 z-10 border-b bg-muted/80 px-3 py-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground backdrop-blur">{g.label} · {g.items.length}</div>
                                    {g.items.map((c) => {
                                        const on = picked.has(keyOf(c));
                                        return (
                                            <button key={keyOf(c)} type="button" role="option" aria-selected={on} className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-accent ${on ? "bg-accent/60" : ""}`} onClick={() => toggle(c)}>
                                                <Checkbox checked={on} tabIndex={-1} aria-hidden className="pointer-events-none" />
                                                {c.person ? <MemberAvatar person={c.person} size="sm" /> : <span className="flex size-6 items-center justify-center rounded-full bg-muted">{c.type === "BRANCH" ? <GitBranch className="size-3.5" /> : c.type === "PROJECT" ? <Building2 className="size-3.5" /> : <Users className="size-3.5" />}</span>}
                                                <span className="min-w-0 flex-1"><span className="block truncate">{c.name}</span><span className="block truncate text-xs text-muted-foreground">{c.hint}</span></span>
                                            </button>
                                        );
                                    })}
                                </div>
                            ))}
                        </div>
                        {picked.size > 0 && (
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-sm text-muted-foreground">{picked.size} selected</span>
                                <div className="flex gap-2">
                                    <Button variant="ghost" size="sm" onClick={() => setPicked(new Map())}>Clear</Button>
                                    <Button size="sm" onClick={() => void shareSelected()} disabled={add.isPending}>{add.isPending && <Loader2 className="size-4 animate-spin" />}Share as {BoardShareRoleFormOptions.find((o) => o.id === role)?.label.toLowerCase()}</Button>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {caps.can_share && (requests.data?.length ?? 0) > 0 && (
                    <div className="space-y-2 rounded-lg border border-[color:var(--chart-4)]/40 bg-[color:var(--chart-4)]/5 p-3">
                        <div className="text-sm font-medium">Access requests</div>
                        {requests.data!.map((r) => (
                            <div key={r.id} className="flex flex-wrap items-center gap-2">
                                {r.requester && <MemberAvatar person={r.requester.user} size="sm" showName />}
                                <span className="text-xs text-muted-foreground">wants to {r.requested_role === "EDITOR" ? "edit" : r.requested_role === "COMMENTER" ? "comment" : "view"}</span>
                                {r.message && <span className="w-full text-xs italic text-muted-foreground">“{r.message}”</span>}
                                <div className="ml-auto flex gap-1">
                                    <Button size="sm" variant="outline" onClick={() => decide.mutate({ id: board.id, requestId: r.id, approve: false })}>Decline</Button>
                                    <Button size="sm" onClick={() => decide.mutate({ id: board.id, requestId: r.id, approve: true, role: r.requested_role })}>Approve</Button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                <div className="space-y-1">
                    <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">People with access</div>
                    {shares.isPending ? <div className="space-y-2"><Skeleton className="h-9" /><Skeleton className="h-9" /></div> : (
                        <div className="divide-y">
                            {board.owner && (
                                <div className="flex items-center gap-2 py-2">
                                    <MemberAvatar person={board.owner.user} size="md" showName />
                                    <span className="ml-auto text-sm text-muted-foreground">Owner</span>
                                </div>
                            )}
                            {(shares.data?.shares ?? []).map((s) => (
                                <div key={s.id} className="flex items-center gap-2 py-2">
                                    {s.member ? <MemberAvatar person={s.member.user} size="md" showName /> : (
                                        <span className="flex min-w-0 items-center gap-2 text-sm"><span className="flex size-8 items-center justify-center rounded-full bg-muted"><Users className="size-4" /></span><span className="truncate">{s.name}</span><span className="text-xs text-muted-foreground">{s.principal_type.toLowerCase().replace("_", " ")}</span></span>
                                    )}
                                    <div className="ml-auto flex items-center gap-1">
                                        {caps.can_share ? (
                                            <Select value={s.role} onValueChange={(v) => update.mutate({ id: board.id, shareId: s.id, role: v as BoardShareRole })}>
                                                <SelectTrigger className="h-8 w-32" aria-label={`Role of ${s.name}`}><SelectValue /></SelectTrigger>
                                                <SelectContent>{BoardShareRoleFormOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                                            </Select>
                                        ) : <span className="text-sm text-muted-foreground">{BoardRoleFormOptions.find((o) => o.id === s.role)?.label}</span>}
                                        {caps.can_share && <Button variant="ghost" size="icon" className="size-8" aria-label={`Remove ${s.name}`} onClick={() => remove.mutate({ id: board.id, shareId: s.id })}><X className="size-4" /></Button>}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="space-y-2 rounded-lg border p-3">
                    <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">General access</div>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted">{generalAccess === "ORGANIZATION" ? <Building2 className="size-4" /> : <Lock className="size-4" />}</span>
                        <Select value={generalAccess} disabled={!canChangeGeneral || general.isPending} onValueChange={(v) => general.mutate({ id: board.id, general_access: v as BoardGeneralAccess, general_access_role: generalRole })}>
                            <SelectTrigger className="flex-1" aria-label="General access"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                {BoardGeneralAccessFormOptions.filter((o) => o.id === "RESTRICTED" || board.organization_wide_allowed || generalAccess === "ORGANIZATION").map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}
                            </SelectContent>
                        </Select>
                        {generalAccess === "ORGANIZATION" && (
                            <Select value={generalRole} disabled={!canChangeGeneral} onValueChange={(v) => general.mutate({ id: board.id, general_access: "ORGANIZATION", general_access_role: v as BoardRole })}>
                                <SelectTrigger className="sm:w-36" aria-label="Organization role"><SelectValue /></SelectTrigger>
                                <SelectContent>{BoardShareRoleFormOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                            </Select>
                        )}
                    </div>
                    {!board.organization_wide_allowed && generalAccess !== "ORGANIZATION" && <p className="text-xs text-muted-foreground">Your organization does not allow boards public to the organization.</p>}
                </div>

                <div className="flex justify-between gap-2">
                    <Button variant="outline" onClick={copyLink}>{copied ? <Check className="size-4" /> : <Link2 className="size-4" />}{copied ? "Copied" : "Copy link"}</Button>
                    <Button onClick={() => onOpenChange(false)}>{add.isPending && <Loader2 className="size-4 animate-spin" />}Done</Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
