import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Loader2, Sparkles, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useBoardAiAsk, useBoardAiGenerate, useBoardAiSummarize, useBoardLint, useBoardLintFix } from "@/features/boards/hooks/use-board-ai";
import type { BoardAiGenerateKind, BoardAiLintResult, BoardAiSummary, BoardLintPreset } from "@/features/boards/interfaces/board-ai.interfaces";
import type { BoardLive } from "../engine/board-live";

const KINDS: { id: BoardAiGenerateKind; label: string; hint: string }[] = [
    { id: "diagram", label: "Diagram", hint: "A flowchart, ER or architecture diagram. Paste a spec, Prisma/SQL schema or docker-compose as material." },
    { id: "wireframe", label: "Wireframe", hint: "A UI screen as editable frames and text." },
    { id: "stickies", label: "Sticky notes", hint: "Brainstorm ideas as sticky notes." },
];
const PRESETS: { id: BoardLintPreset; label: string }[] = [{ id: "recommended", label: "Recommended" }, { id: "strict", label: "Strict" }, { id: "accessibility", label: "Accessibility" }];

type AiErr = Error & { code?: string };
function AiError({ error }: { error: unknown }) {
    if (!error) return null;
    const e = error as AiErr;
    return (
        <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-2 text-xs text-destructive">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
            <span>{e.message}{(e.code === "ai_not_connected" || e.code === "ai_key_unreadable") && <> <Link to="/admin/integrations" className="font-medium underline">Open Integrations</Link></>}</span>
        </div>
    );
}

/**
 * AI on boards (21 §14): generate diagrams, wireframes and sticky notes as editable layers; summarize a brainstorm into
 * themes and proposed tasks; lint a design (contrast, touch targets, spacing, off-token colors) and fix it; ask about the
 * board. Runs on the organization's own AI connection; lint needs no AI key.
 * @perm boards.ai.use · generate / write / fix: EDITOR · ask / summarize / lint: VIEWER
 * @api POST /boards/:id/ai/{generate,summarize,lint,lint/fix,ask}
 * @mcp boards_ai_generate · boards_ai_summarize · boards_ai_lint · boards_ai_lint_fix · boards_ai_ask
 */
export function AiDialog({ open, onOpenChange, boardId, live, canEdit, currentPage, defaultTab = "generate" }: { open: boolean; onOpenChange: (o: boolean) => void; boardId: string; live: BoardLive | null; canEdit: boolean; currentPage: string; defaultTab?: string }) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="flex max-h-[90dvh] max-w-xl flex-col">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2"><Sparkles className="size-4" />AI</DialogTitle>
                    <DialogDescription>Uses your organization's AI connection. Results are normal layers you can edit, and Ctrl+Z works from the server's version history.</DialogDescription>
                </DialogHeader>
                <Tabs defaultValue={canEdit ? defaultTab : "ask"} className="flex min-h-0 flex-1 flex-col">
                    <TabsList className="grid w-full grid-cols-4">
                        <TabsTrigger value="generate" disabled={!canEdit}>Generate</TabsTrigger>
                        <TabsTrigger value="summarize">Summarize</TabsTrigger>
                        <TabsTrigger value="lint">Lint</TabsTrigger>
                        <TabsTrigger value="ask">Ask</TabsTrigger>
                    </TabsList>
                    <div className="min-h-0 flex-1 overflow-y-auto pt-3">
                        <TabsContent value="generate" className="mt-0"><GenerateTab boardId={boardId} live={live} currentPage={currentPage} onDone={() => onOpenChange(false)} /></TabsContent>
                        <TabsContent value="summarize" className="mt-0"><SummarizeTab boardId={boardId} live={live} canEdit={canEdit} currentPage={currentPage} /></TabsContent>
                        <TabsContent value="lint" className="mt-0"><LintTab boardId={boardId} live={live} canEdit={canEdit} currentPage={currentPage} /></TabsContent>
                        <TabsContent value="ask" className="mt-0"><AskTab boardId={boardId} currentPage={currentPage} /></TabsContent>
                    </div>
                </Tabs>
            </DialogContent>
        </Dialog>
    );
}

function GenerateTab({ boardId, live, currentPage, onDone }: { boardId: string; live: BoardLive | null; currentPage: string; onDone: () => void }) {
    const gen = useBoardAiGenerate();
    const [kind, setKind] = useState<BoardAiGenerateKind>("diagram");
    const [prompt, setPrompt] = useState("");
    const [source, setSource] = useState("");
    const [count, setCount] = useState(12);
    const run = async () => {
        const c = live?.viewportCenter();
        const r = await gen.mutateAsync({ id: boardId, kind, prompt: prompt.trim(), source_text: source.trim() || undefined, page: currentPage || undefined, ...(kind === "stickies" ? { count } : {}), ...(c ? { x: Math.round(c.x), y: Math.round(c.y) } : {}) });
        onDone();
        // The layers arrive through the live room a moment later.
        setTimeout(() => live?.selectNode(r.node_id), 700);
    };
    return (
        <div className="space-y-3">
            <div className="grid grid-cols-3 gap-1.5">
                {KINDS.map((k) => (
                    <button key={k.id} type="button" onClick={() => setKind(k.id)} className={cn("rounded-md border px-2 py-2 text-left text-xs", kind === k.id ? "border-primary bg-primary/5" : "hover:bg-accent")} aria-pressed={kind === k.id}>
                        <div className="font-medium">{k.label}</div>
                    </button>
                ))}
            </div>
            <p className="text-xs text-muted-foreground">{KINDS.find((k) => k.id === kind)?.hint}</p>
            <div className="space-y-1">
                <Label htmlFor="ai-prompt">Prompt</Label>
                <Textarea id="ai-prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={3} maxLength={4000} placeholder={kind === "diagram" ? "Customer onboarding flow from sign-up to first invoice" : kind === "wireframe" ? "Mobile login screen with email, password and SSO buttons" : "Ideas to reduce churn in the first 30 days"} />
            </div>
            {kind === "diagram" && (
                <div className="space-y-1">
                    <Label htmlFor="ai-source">Material (optional)</Label>
                    <Textarea id="ai-source" value={source} onChange={(e) => setSource(e.target.value)} rows={4} className="font-mono text-xs" placeholder="Paste a spec, Prisma or SQL schema, docker-compose or Terraform" />
                </div>
            )}
            {kind === "stickies" && (
                <div className="flex items-center gap-2"><Label htmlFor="ai-count" className="text-sm font-normal">How many</Label><Input id="ai-count" type="number" min={1} max={40} value={count} onChange={(e) => setCount(Math.min(40, Math.max(1, Number(e.target.value) || 12)))} className="h-8 w-20" /></div>
            )}
            <AiError error={gen.error} />
            <Button className="w-full" disabled={!prompt.trim() || gen.isPending} onClick={() => void run()}>{gen.isPending ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />}Generate</Button>
        </div>
    );
}

function SummarizeTab({ boardId, live, canEdit, currentPage }: { boardId: string; live: BoardLive | null; canEdit: boolean; currentPage: string }) {
    const sum = useBoardAiSummarize();
    const [write, setWrite] = useState(false);
    const [result, setResult] = useState<BoardAiSummary | null>(null);
    return (
        <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Groups the sticky notes on this page into themes, writes a summary and proposes follow-up tasks.</p>
            {canEdit && <label className="flex items-center justify-between text-sm">Also add the summary to the board<Switch checked={write} onCheckedChange={setWrite} /></label>}
            <AiError error={sum.error} />
            <Button className="w-full" disabled={sum.isPending} onClick={async () => { const r = await sum.mutateAsync({ id: boardId, page: currentPage || undefined, write_to_board: write }); setResult(r); if (r.node_id) setTimeout(() => live?.selectNode(r.node_id!), 700); }}>
                {sum.isPending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}Summarize
            </Button>
            {result && (
                <div className="space-y-3 rounded-md border p-3 text-sm">
                    <p>{result.summary}</p>
                    {result.themes.map((t) => (
                        <div key={t.title}>
                            <button type="button" className="font-medium hover:underline" onClick={() => live?.select(t.sticky_ids)}>{t.title} <span className="text-xs font-normal text-muted-foreground">({t.sticky_ids.length})</span></button>
                            <p className="text-xs text-muted-foreground">{t.summary}</p>
                        </div>
                    ))}
                    {result.proposed_tasks.length > 0 && (
                        <div>
                            <div className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Proposed tasks</div>
                            <ul className="list-disc space-y-0.5 pl-4 text-xs">{result.proposed_tasks.map((t) => <li key={t.title}><span className="font-medium">{t.title}</span> — {t.description}</li>)}</ul>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

function LintTab({ boardId, live, canEdit, currentPage }: { boardId: string; live: BoardLive | null; canEdit: boolean; currentPage: string }) {
    const lint = useBoardLint();
    const fix = useBoardLintFix();
    const [preset, setPreset] = useState<BoardLintPreset>("recommended");
    const [result, setResult] = useState<BoardAiLintResult | null>(null);
    const selected = live?.selectedIds()[0];
    const run = async () => setResult(await lint.mutateAsync({ id: boardId, page: currentPage || undefined, node: selected, preset }));
    return (
        <div className="space-y-3">
            <div className="flex gap-2">
                <Select value={preset} onValueChange={(v) => setPreset(v as BoardLintPreset)}>
                    <SelectTrigger className="h-9 flex-1" aria-label="Rules"><SelectValue /></SelectTrigger>
                    <SelectContent>{PRESETS.map((p) => <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>)}</SelectContent>
                </Select>
                <Button disabled={lint.isPending} onClick={() => void run()}>{lint.isPending && <Loader2 className="size-4 animate-spin" />}Check {selected ? "selection" : "page"}</Button>
            </div>
            <AiError error={lint.error ?? fix.error} />
            {result && (
                <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded bg-destructive/10 px-1.5 py-0.5 text-destructive">{result.counts.errors} errors</span>
                        <span className="rounded bg-[color:var(--chart-4)]/15 px-1.5 py-0.5 text-[color:var(--chart-4)]">{result.counts.warnings} warnings</span>
                        <span className="rounded bg-muted px-1.5 py-0.5">{result.counts.info} info</span>
                        {canEdit && result.counts.fixable > 0 && (
                            <Button size="sm" variant="outline" className="ml-auto h-7 text-xs" disabled={fix.isPending} onClick={async () => { await fix.mutateAsync({ id: boardId, page: currentPage || undefined, preset }); await run(); }}>
                                {fix.isPending && <Loader2 className="size-3.5 animate-spin" />}Fix {result.counts.fixable}
                            </Button>
                        )}
                    </div>
                    {result.issues.length === 0 ? <p className="text-sm text-muted-foreground">No issues found.</p> : (
                        <ul className="divide-y rounded-md border text-xs">
                            {result.issues.map((i, n) => (
                                <li key={n} className="p-2">
                                    <button type="button" className="text-left" onClick={() => i.node_id && live?.selectNode(i.node_id)}>
                                        <span className={cn("mr-1.5 font-medium", i.severity === "error" ? "text-destructive" : i.severity === "warning" ? "text-[color:var(--chart-4)]" : "text-muted-foreground")}>{i.severity}</span>
                                        {i.message}{i.node_name && <span className="text-muted-foreground"> · {i.node_name}</span>}
                                    </button>
                                    {i.suggestion && <div className="mt-0.5 text-muted-foreground">{i.suggestion}</div>}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}
        </div>
    );
}

function AskTab({ boardId, currentPage }: { boardId: string; currentPage: string }) {
    const ask = useBoardAiAsk();
    const [q, setQ] = useState("");
    return (
        <div className="space-y-3">
            <Textarea value={q} onChange={(e) => setQ(e.target.value)} rows={2} placeholder="Explain this diagram · What did we decide? · Which steps have no owner?" maxLength={2000} aria-label="Question" />
            <AiError error={ask.error} />
            <Button className="w-full" disabled={!q.trim() || ask.isPending} onClick={() => ask.mutate({ id: boardId, question: q.trim(), page: currentPage || undefined })}>{ask.isPending && <Loader2 className="size-4 animate-spin" />}Ask</Button>
            {ask.data && <div className="whitespace-pre-wrap rounded-md border p-3 text-sm">{ask.data.answer}</div>}
        </div>
    );
}
