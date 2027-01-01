import { useState } from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Folders, Loader2, Plus } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { usePermission } from "@/hooks/use-permission";
import { formatCount } from "@/lib/format";
import { useBoardSpaces, useCreateBoardSpace } from "@/features/boards/hooks/use-boards";
import { Routes } from "@/routes/routes";

const schema = z.object({ name: z.string().trim().min(1, "Name the space").max(120), description: z.string().max(2000).optional() });
type Values = z.infer<typeof schema>;

/**
 * /boards/spaces — team spaces (21 §4): a space groups boards for a team; members get the space's role on its boards.
 * @perm VIEW boards.boards.read · create boards.spaces.manage
 * @api GET/POST /board-spaces
 * @mcp boards_spaces_list
 */
export default function BoardSpacesPage() {
    const spaces = useBoardSpaces();
    const canManage = usePermission("boards.spaces.manage");
    const [open, setOpen] = useState(false);
    const create = useCreateBoardSpace();
    const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { name: "", description: "" } });
    const submit = form.handleSubmit(async (v) => { await create.mutateAsync({ name: v.name, description: v.description || undefined }); setOpen(false); form.reset(); });

    return (
        <Page>
            <PageHeader title="Spaces" documentTitle="Spaces · Boards" description="Team areas for boards. Members of a space can open its boards." actions={canManage ? <Button onClick={() => setOpen(true)}><Plus className="size-4" />New space</Button> : undefined} />
            {spaces.isPending ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}</div>
            ) : spaces.isError ? <ErrorState error={spaces.error} onRetry={() => spaces.refetch()} card /> : (spaces.data ?? []).length === 0 ? (
                <EmptyState card icon={Folders} title="No spaces yet" description="Spaces you are a member of appear here." action={canManage ? <Button onClick={() => setOpen(true)}><Plus className="size-4" />New space</Button> : undefined} />
            ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {spaces.data!.map((s) => (
                        <Link key={s.id} to={Routes.boards.space(s.id)} className="rounded-xl border bg-card p-4 text-card-foreground transition hover:border-primary/40 hover:shadow-sm">
                            <div className="flex items-center gap-3">
                                <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary"><Folders className="size-4" /></span>
                                <div className="min-w-0">
                                    <div className="truncate font-medium">{s.name}</div>
                                    <div className="text-xs text-muted-foreground">{formatCount(s.board_count, "board")} · {formatCount(s.member_count, "member")}</div>
                                </div>
                            </div>
                            {s.description && <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{s.description}</p>}
                        </Link>
                    ))}
                </div>
            )}
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader><DialogTitle>New space</DialogTitle><DialogDescription>You become a member. Add people from the space page.</DialogDescription></DialogHeader>
                    <Form {...form}>
                        <form onSubmit={submit} className="space-y-3">
                            <FormField control={form.control} name="name" render={({ field }) => (<FormItem><FormLabel>Name</FormLabel><FormControl><Input {...field} autoFocus /></FormControl><FormMessage /></FormItem>)} />
                            <FormField control={form.control} name="description" render={({ field }) => (<FormItem><FormLabel>Description</FormLabel><FormControl><Textarea {...field} rows={3} /></FormControl><FormMessage /></FormItem>)} />
                            <DialogFooter>
                                <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                                <Button type="submit" disabled={create.isPending}>{create.isPending && <Loader2 className="size-4 animate-spin" />}Create</Button>
                            </DialogFooter>
                        </form>
                    </Form>
                </DialogContent>
            </Dialog>
        </Page>
    );
}
