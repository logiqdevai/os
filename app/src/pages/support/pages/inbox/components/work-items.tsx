import { Link } from "react-router-dom";
import { Bot, ListTodo, MoreHorizontal, Ticket, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Section } from "@/components/ui/page";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { usePermission } from "@/hooks/use-permission";
import { useConversationTasks, useRejectAiSuggestion, useWorkSuggestions } from "@/features/support/hooks/use-support";
import type { AiSuggestion, SupportMessage, WorkKind } from "@/features/support/interfaces/support.interfaces";
import { Routes } from "@/routes/routes";

/**
 * "…" on a message (ours or the customer's): create a ticket or a task from it with AI (13 §3, §4).
 * @perm support.ai.use + support.tickets.create / tasks.tasks.create
 */
export function MessageWorkMenu({ message, onPick }: { message: SupportMessage; onPick: (kind: WorkKind) => void }) {
    const canAi = usePermission("support.ai.use");
    const canTicket = usePermission("support.tickets.create");
    const canTask = usePermission("tasks.tasks.create");
    if (!canAi || (!canTicket && !canTask) || message.kind === "SYSTEM") return null;
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" className="size-6" aria-label="Message actions"><MoreHorizontal className="size-3.5" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                <DropdownMenuLabel className="flex items-center gap-1.5 text-xs font-normal text-muted-foreground"><Bot className="size-3.5" /> From this message, with AI</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {canTicket && <DropdownMenuItem onSelect={() => onPick("TICKET")}><Ticket /> Create ticket</DropdownMenuItem>}
                {canTask && <DropdownMenuItem onSelect={() => onPick("TASK")}><ListTodo /> Create task</DropdownMenuItem>}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

/**
 * Pending AI proposals to open a ticket or task from a customer message (channel set to "AI proposes"), above the composer.
 * Review opens the editable dialog; Reject records the decision (accuracy feedback).
 * @perm support.ai.use
 * @api GET /support/ai/suggestions?conversation_id&status=PENDING · POST …/:id/reject
 */
export function WorkProposals({ conversationId, onReview }: { conversationId: string; onReview: (s: AiSuggestion) => void }) {
    const canAi = usePermission("support.ai.use");
    const proposals = useWorkSuggestions(conversationId, canAi);
    const reject = useRejectAiSuggestion();
    const items = (proposals.data ?? []).filter((s) => !(reject.isPending && reject.variables?.id === s.id));
    if (!items.length) return null;
    return (
        <div className="space-y-1.5 border-t border-border bg-violet-soft/50 px-3 py-2 md:px-6">
            {items.map((s) => {
                const ticket = s.kind === "TICKET_CREATION";
                return (
                    <div key={s.id} className="flex flex-wrap items-center gap-2 text-[13px]">
                        <Bot className="size-4 shrink-0 text-violet" />
                        <span className="min-w-0 flex-1 text-foreground">
                            AI proposes a {ticket ? "ticket" : "task"}: <span className="font-medium">{String(s.payload.title ?? "")}</span>
                            {s.confidence !== null && <span className="text-muted-foreground"> · {Math.round(s.confidence * 100)}% sure</span>}
                        </span>
                        <Button size="sm" onClick={() => onReview(s)}>{ticket ? <Ticket /> : <ListTodo />} Review</Button>
                        <Button size="sm" variant="ghost" aria-label="Reject the proposal" onClick={() => reject.mutate({ id: s.id })}><X /> Reject</Button>
                    </div>
                );
            })}
        </div>
    );
}

/**
 * Tasks created from this conversation (details panel). Hidden when there are none.
 * @perm support.conversations.read (list) · opening a task needs tasks.tasks.read
 * @api GET /support/ai/conversations/:id/tasks
 */
export function ConversationTasksSection({ conversationId }: { conversationId: string }) {
    const tasks = useConversationTasks(conversationId);
    if (!tasks.data?.length) return null;
    return (
        <Section title="Tasks">
            <ul className="space-y-2">
                {tasks.data.map((t) => (
                    <li key={t.id}>
                        <Link to={Routes.tasks.task(t.identifier)} className="block rounded-md border border-border p-2 transition-colors hover:bg-secondary/60">
                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                <ListTodo className="size-3.5" /> {t.identifier}
                                {t.status && <Badge className="ml-auto" variant={t.done ? "success" : "neutral"}>{t.status.name}</Badge>}
                            </div>
                            <div className={cn("mt-1 truncate text-[13px] text-foreground", t.done && "text-muted-foreground line-through")}>{t.title}</div>
                        </Link>
                    </li>
                ))}
            </ul>
        </Section>
    );
}
