import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { LayoutTemplate, Plus, Search, Users, X } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { usePermission } from "@/hooks/use-permission";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { personName } from "@/lib/format";
import { BoardShareRoleFormOptions, BoardRoleFormOptions } from "@/config/constants/dropdowns/boards/boards.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { useAddSpaceMember, useBoardDirectory, useBoardSpace, useBoards, useRemoveSpaceMember, useToggleFavorite, useDuplicateBoard } from "@/features/boards/hooks/use-boards";
import type { BoardShareRole } from "@/features/boards/interfaces/boards.interfaces";
import { BoardCard } from "@/pages/boards/components/board-card";
import { NewBoardDialog } from "@/pages/boards/components/new-board-dialog";
import { Routes } from "@/routes/routes";

/**
 * /boards/spaces/:id — a space's boards and members (21 §4).
 * @perm VIEW boards.boards.read + space member · manage boards.spaces.manage (or the space creator)
 * @api GET /board-spaces/:id · GET /boards?space_id= · POST/DELETE /board-spaces/:id/members
 */
export default function BoardSpaceDetailPage() {
    const { id = "" } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const space = useBoardSpace(id);
    const boards = useBoards({ tab: "all", space_id: id, limit: 100 });
    const canCreate = usePermission("boards.boards.create");
    const [newOpen, setNewOpen] = useState(false);
    const [q, setQ] = useState("");
    const debounced = useDebouncedValue(q, 200);
    const [role, setRole] = useState<BoardShareRole>("EDITOR");
    const directory = useBoardDirectory(debounced, !!q);
    const addMember = useAddSpaceMember();
    const removeMember = useRemoveSpaceMember();
    const favorite = useToggleFavorite();
    const duplicate = useDuplicateBoard();

    if (space.isPending) return <Page><Skeleton className="mb-6 h-10 w-64" /><Skeleton className="h-64 rounded-xl" /></Page>;
    if (space.isError || !space.data) return <Page><ErrorState error={space.error} card /></Page>;
    const s = space.data;
    const memberIds = new Set(s.members.map((m) => m.principal_id));

    return (
        <Page>
            <PageHeader title={s.name} documentTitle={`${s.name} · Boards`} description={s.description ?? undefined} back={{ to: Routes.boards.spaces, label: "Spaces" } as never}
                actions={canCreate ? <Button onClick={() => setNewOpen(true)}><Plus className="size-4" />New board</Button> : undefined} />
            <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
                <div>
                    {boards.isPending ? <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-56 rounded-xl" />)}</div>
                        : (boards.data?.data ?? []).length === 0 ? <EmptyState card icon={LayoutTemplate} title="No boards in this space" action={canCreate ? <Button onClick={() => setNewOpen(true)}><Plus className="size-4" />New board</Button> : undefined} />
                            : (
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                                    {boards.data!.data.map((b) => <BoardCard key={b.id} board={b} onFavorite={(x) => favorite.mutate({ id: x.id, favorite: !x.is_favorite })} onDuplicate={canCreate ? async (x) => { const d = await duplicate.mutateAsync({ id: x.id }); navigate(Routes.boards.board(d.id)); } : undefined} />)}
                                </div>
                            )}
                </div>
                <aside className="space-y-3 rounded-xl border bg-card p-4 text-card-foreground">
                    <div className="flex items-center gap-2 text-sm font-semibold"><Users className="size-4" />Members</div>
                    {s.can_manage && (
                        <div className="space-y-2">
                            <div className="relative">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Add people" className="pl-8" aria-label="Add people to the space" />
                            </div>
                            <Select value={role} onValueChange={(v) => setRole(v as BoardShareRole)}>
                                <SelectTrigger aria-label="Role"><SelectValue /></SelectTrigger>
                                <SelectContent>{BoardShareRoleFormOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                            </Select>
                            {q && (
                                <div className="max-h-48 overflow-y-auto rounded-md border">
                                    {(directory.data?.members ?? []).filter((m) => !memberIds.has(m.id)).slice(0, 8).map((m) => (
                                        <button key={m.id} type="button" className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-sm hover:bg-accent" onClick={async () => { await addMember.mutateAsync({ id, principal_type: "MEMBER", principal_id: m.id, role }); setQ(""); }}>
                                            <MemberAvatar person={m.user} size="sm" /><span className="truncate">{personName(m.user)}</span>
                                        </button>
                                    ))}
                                    {(directory.data?.teams ?? []).filter((t) => !memberIds.has(t.id)).slice(0, 4).map((t) => (
                                        <button key={t.id} type="button" className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-sm hover:bg-accent" onClick={async () => { await addMember.mutateAsync({ id, principal_type: "TEAM", principal_id: t.id, role }); setQ(""); }}>
                                            <Users className="size-4" /><span className="truncate">{t.name}</span><span className="text-xs text-muted-foreground">Team</span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                    <div className="divide-y">
                        {s.members.map((m) => (
                            <div key={m.id} className="flex items-center gap-2 py-2 text-sm">
                                {m.member ? <MemberAvatar person={m.member.user} size="sm" showName /> : <span className="flex min-w-0 items-center gap-2"><Users className="size-4" /><span className="truncate">{m.name}</span></span>}
                                <span className="ml-auto text-xs text-muted-foreground">{getDropdownOptionLabel(BoardRoleFormOptions, m.role)}</span>
                                {s.can_manage && <Button variant="ghost" size="icon" className="size-7" aria-label={`Remove ${m.name}`} onClick={() => removeMember.mutate({ id, memberId: m.id })}><X className="size-3.5" /></Button>}
                            </div>
                        ))}
                    </div>
                </aside>
            </div>
            <NewBoardDialog open={newOpen} onOpenChange={setNewOpen} spaceId={id} />
        </Page>
    );
}
