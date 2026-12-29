import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { FileUp, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { BoardKindFilterOptions } from "@/config/constants/dropdowns/boards/boards.options";
import { useBoardTemplates, useCreateBoard, useImportBoardFile } from "@/features/boards/hooks/use-boards";
import type { BoardKind } from "@/features/boards/interfaces/boards.interfaces";
import { BoardKindIcon, BoardPreview } from "./board-kind-icon";

const schema = z.object({ title: z.string().trim().min(1, "Give the board a name").max(200) });
type Values = z.infer<typeof schema>;

/**
 * New board (21 §4): pick a template (built-in or the organization's), name it, create — or import a .fig / .svg /
 * .csv / .mmd file as a new board. Opens the editor on success.
 * @perm boards.boards.create
 * @api GET /boards/templates · POST /boards · POST /boards/imports/upload
 * @mcp boards_templates_list · boards_boards_create · boards_import_create
 */
export function NewBoardDialog({ open, onOpenChange, spaceId }: { open: boolean; onOpenChange: (open: boolean) => void; spaceId?: string | null }) {
    const navigate = useNavigate();
    const [kind, setKind] = useState<BoardKind | "all">("all");
    const [template, setTemplate] = useState<string>("blank-whiteboard");
    const templates = useBoardTemplates(undefined, open);
    const create = useCreateBoard();
    const importFile = useImportBoardFile();
    const fileRef = useRef<HTMLInputElement>(null);
    const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { title: "Untitled board" } });

    useEffect(() => { if (open) { form.reset({ title: "Untitled board" }); setTemplate("blank-whiteboard"); setKind("all"); } }, [open, form]);

    const builtin = (templates.data?.builtin ?? []).filter((t) => kind === "all" || t.kind === kind);
    const org = (templates.data?.organization ?? []).filter((t) => kind === "all" || t.kind === kind);

    const submit = form.handleSubmit(async (v) => {
        const board = await create.mutateAsync({ title: v.title, template, space_id: spaceId ?? null });
        onOpenChange(false);
        navigate(`/boards/${board.id}`);
    });
    const onFile = async (file: File | undefined) => {
        if (!file) return;
        const res = await importFile.mutateAsync({ file, space_id: spaceId ?? null });
        onOpenChange(false);
        navigate(`/boards/${res.board_id}`);
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="flex max-h-[92dvh] flex-col gap-4 sm:max-w-4xl">
                <DialogHeader>
                    <DialogTitle>New board</DialogTitle>
                    <DialogDescription>Start from a template, a blank canvas, or import a Figma (.fig), SVG, CSV or Mermaid file.</DialogDescription>
                </DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                    <Tabs value={kind} onValueChange={(v) => setKind(v as BoardKind | "all")}>
                        <TabsList>
                            {BoardKindFilterOptions.map((o) => <TabsTrigger key={o.id} value={o.id}>{o.id === "all" ? "All" : o.label}</TabsTrigger>)}
                        </TabsList>
                    </Tabs>
                    <input ref={fileRef} type="file" accept=".fig,.svg,.csv,.mmd,.mermaid" className="hidden" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
                    <Button type="button" variant="outline" size="sm" className="ml-auto" onClick={() => fileRef.current?.click()} disabled={importFile.isPending}>
                        {importFile.isPending ? <Loader2 className="size-4 animate-spin" /> : <FileUp className="size-4" />}Import file
                    </Button>
                </div>
                <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
                    {templates.isPending ? (
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-36 rounded-xl" />)}</div>
                    ) : (
                        <div className="space-y-5">
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                                {builtin.map((t) => (
                                    <button key={t.key} type="button" onClick={() => { setTemplate(t.key); if (form.getValues("title") === "Untitled board" || builtin.some((b) => b.name === form.getValues("title"))) form.setValue("title", t.key.startsWith("blank-") ? "Untitled board" : t.name); }}
                                        className={cn("flex flex-col items-start gap-2 rounded-xl border bg-card p-3 text-left transition hover:border-primary/50", template === t.key && "border-primary ring-2 ring-primary/30")}>
                                        <BoardKindIcon kind={t.kind} boxed />
                                        <div className="min-w-0">
                                            <div className="truncate text-sm font-medium">{t.name}</div>
                                            <div className="line-clamp-2 text-xs text-muted-foreground">{t.description}</div>
                                        </div>
                                    </button>
                                ))}
                            </div>
                            {org.length > 0 && (
                                <div>
                                    <div className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Your organization</div>
                                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                                        {org.map((t) => (
                                            <button key={t.id} type="button" onClick={() => { setTemplate(t.id); form.setValue("title", t.title); }}
                                                className={cn("overflow-hidden rounded-xl border bg-card text-left transition hover:border-primary/50", template === t.id && "border-primary ring-2 ring-primary/30")}>
                                                <BoardPreview svg={t.preview_svg} kind={t.kind} className="aspect-[16/10] w-full border-b" />
                                                <div className="truncate p-2 text-sm font-medium">{t.title}</div>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
                <Form {...form}>
                    <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                        <FormField control={form.control} name="title" render={({ field }) => (
                            <FormItem className="flex-1">
                                <FormLabel>Name</FormLabel>
                                <FormControl><Input {...field} autoFocus maxLength={200} /></FormControl>
                                <FormMessage />
                            </FormItem>
                        )} />
                        <DialogFooter className="sm:pb-0">
                            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                            <Button type="submit" disabled={create.isPending}>{create.isPending && <Loader2 className="size-4 animate-spin" />}Create board</Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
