import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, ArrowUp, Copy, Ellipsis, Hash, History, Loader2, MessageSquarePlus, Settings2, Sparkles, Square, Trash2, X } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Markdown } from "@/components/ui/markdown";
import { Skeleton } from "@/components/ui/skeleton";
import { useCopyFeedback } from "@/components/ui/copy-button";
import { toast } from "@/hooks/use-toast";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { useAssistantChat, useAssistantConversations, useAssistantStatus, useDeleteAssistantConversation } from "@/features/assistant/hooks/use-assistant";
import type { AssistantMessage } from "@/features/assistant/interfaces/assistant.interfaces";
import { AssistantToolCard } from "./assistant-tool-card";
import { chatToMarkdown } from "./chat-markdown";
import { McpToolPermissionsView } from "@/components/mcp/mcp-tool-permissions-view";
import { Routes } from "@/routes/routes";
import { SlidingColumn } from "@/components/layout/sliding-column";

const LAST_KEY = "lq.assistant.conversation";
const SUGGESTIONS = ["How do I issue an invoice to a lead?", "What can you do for me?", "Show my open tasks due this week", "How do I invite a teammate?"];

/**
 * In-app AI assistant (21) — right-side panel opened from the app bar (sparkles). From lg up it is docked as a column
 * of the shell (like the context panel), so it pushes the page instead of covering it; below lg it opens as a sheet.
 * Answers "how do I…" from the Guide with links to the screens, and reads or changes data with the member's own
 * permissions; a change waits for Approve unless the member set that action to Always allow (Tool permissions, in
 * the ⋯ menu — the same MCP tool permissions as Settings → MCP clients, for all the member's AI agents). Runs on the
 * organization's default AI connection (OpenAI or Anthropic).
 * @perm platform.assistant.use (members only)
 * @api GET /assistant/status · GET /assistant/conversations · GET/DELETE /assistant/conversations/:id
 *      POST /assistant/messages (SSE) · POST /assistant/conversations/:id/approvals (SSE, always_allow)
 *      GET/PUT /mcp-tool-permissions[/:tool]
 * @states not configured · spend limit · empty chat · streaming · awaiting approval · auto-approved · error · permissions view
 */
export function AssistantPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
    const docked = useIsDocked();
    // The chat loads on first open, then stays mounted.
    const [everOpened, setEverOpened] = useState(open);
    if (open && !everOpened) setEverOpened(true);
    if (docked) {
        // Slides in and out (width transition); the chat stays mounted while closed, so it is still there when reopened.
        return (
            <SlidingColumn open={open} side="right" widthClass="w-[420px]">
                <aside aria-label="AI assistant" className="flex h-full w-full flex-col overflow-hidden border-l border-border bg-[var(--shell-sidebar)]">
                    {everOpened && <AssistantBody open={open} docked onClose={() => onOpenChange(false)} />}
                </aside>
            </SlidingColumn>
        );
    }
    return (
        <Sheet open={open} onOpenChange={onOpenChange} modal={false}>
            <SheetContent side="right" confirmClose={false} onInteractOutside={(e) => e.preventDefault()} className="flex w-full flex-col gap-0 p-0 sm:max-w-[440px]">
                <AssistantBody open={open} onClose={() => onOpenChange(false)} />
            </SheetContent>
        </Sheet>
    );
}

const DOCK_QUERY = "(min-width: 1024px)";

/** True from Tailwind's lg breakpoint up: the assistant is a shell column there, a sheet below. */
function useIsDocked() {
    const [docked, setDocked] = useState(() => typeof window !== "undefined" && window.matchMedia(DOCK_QUERY).matches);
    useEffect(() => {
        const mql = window.matchMedia(DOCK_QUERY);
        const onChange = () => setDocked(mql.matches);
        mql.addEventListener("change", onChange);
        return () => mql.removeEventListener("change", onChange);
    }, []);
    return docked;
}

function AssistantBody({ open, docked, onClose }: { open: boolean; docked?: boolean; onClose: () => void }) {
    const location = useLocation();
    const status = useAssistantStatus(open);
    const conversations = useAssistantConversations(open);
    const remove = useDeleteAssistantConversation();
    const [conversationId, setConversationId] = useState<string | null>(() => {
        try {
            return localStorage.getItem(LAST_KEY);
        } catch {
            return null;
        }
    });
    const chat = useAssistantChat(conversationId, setConversationId);
    const [text, setText] = useState("");
    const [view, setView] = useState<"chat" | "permissions">("chat");
    const scroller = useRef<HTMLDivElement>(null);
    const input = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
        try {
            if (conversationId) localStorage.setItem(LAST_KEY, conversationId);
            else localStorage.removeItem(LAST_KEY);
        } catch {
            /* ignore */
        }
    }, [conversationId]);

    // A remembered chat that was deleted elsewhere: start fresh.
    useEffect(() => {
        if (chat.error === "Could not load this chat.") setConversationId(null);
    }, [chat.error]);

    useEffect(() => {
        scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
    }, [chat.messages]);

    useEffect(() => {
        if (open) setTimeout(() => input.current?.focus(), 50);
    }, [open]);

    const pageTitle = () => document.title.replace(/\s·\sLogiqdev OS$/, "") || null;
    const submit = (value = text) => {
        const t = value.trim();
        if (!t || chat.busy) return;
        setText("");
        chat.send(t, { path: location.pathname + location.search, title: pageTitle() });
    };
    const waiting = chat.messages.some((m) => m.status === "AWAITING_APPROVAL");
    const st = status.data;
    const unavailable = st && (!st.configured || st.spend_limit_reached);

    const Title = docked ? "h2" : SheetTitle;

    const { copy } = useCopyFeedback();
    const copyAndTell = (value: string, title: string) => void copy(value).then((ok) => ok && toast({ title }));
    const chatTitle = conversations.data?.items.find((c) => c.id === conversationId)?.title;

    return (
        <>
                <header className={cn("flex flex-none items-center gap-1 border-b border-border pl-4", docked ? "h-16 pr-3" : "h-14 pr-12")}>
                    <Sparkles className="size-4 text-violet" />
                    {view === "permissions" && <Button variant="ghost" size="icon" aria-label="Back to the chat" onClick={() => setView("chat")}><ArrowLeft /></Button>}
                    <Title className="ml-1.5 flex-1 truncate text-[15px] font-semibold text-foreground">{view === "permissions" ? "Tool permissions" : "AI assistant"}</Title>
                    {!docked && <SheetDescription className="sr-only">Ask how to do something in Logiqdev OS, or ask the assistant to do it for you.</SheetDescription>}
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" aria-label="Chat history"><History /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="max-h-96 w-72 overflow-y-auto">
                            <DropdownMenuLabel>Your chats</DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            {!conversations.data?.items.length && <p className="px-2 py-1.5 text-[13px] text-muted-foreground">No chats yet.</p>}
                            {conversations.data?.items.map((c) => (
                                <DropdownMenuItem key={c.id} onSelect={() => setConversationId(c.id)} className={cn("group flex items-center gap-2", c.id === conversationId && "bg-secondary")}>
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-[13px]">{c.title || "New chat"}</span>
                                        <span className="block text-[11px] text-muted-foreground">{formatDate(c.last_message_at)}</span>
                                    </span>
                                    <button
                                        type="button"
                                        aria-label="Delete chat"
                                        className="rounded p-1 text-muted-foreground opacity-0 hover:text-danger group-hover:opacity-100"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            e.preventDefault();
                                            remove.mutate(c.id, { onSuccess: () => c.id === conversationId && setConversationId(null) });
                                        }}
                                    >
                                        <Trash2 className="size-3.5" />
                                    </button>
                                </DropdownMenuItem>
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>
                    <Button variant="ghost" size="icon" aria-label="New chat" disabled={chat.busy} onClick={() => { setView("chat"); setConversationId(null); }}><MessageSquarePlus /></Button>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" aria-label="More options"><Ellipsis /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56">
                            <DropdownMenuItem onSelect={() => setView("permissions")}><Settings2 /> Tool permissions</DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem disabled={!chat.messages.length || chat.busy} onSelect={() => copyAndTell(chatToMarkdown(chat.messages, chatTitle), "Chat copied as Markdown")}>
                                <Copy /> Copy as Markdown
                            </DropdownMenuItem>
                            {import.meta.env.DEV && (
                                <DropdownMenuItem disabled={!conversationId} onSelect={() => conversationId && copyAndTell(conversationId, "Chat ID copied")}>
                                    <Hash /> Copy chat ID
                                </DropdownMenuItem>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>
                    {docked && <Button variant="ghost" size="icon" aria-label="Close the assistant" onClick={onClose}><X /></Button>}
                </header>

                {view === "permissions" ? (
                    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
                        <McpToolPermissionsView compact canManagePolicy={!!st?.can_manage_tool_policy} />
                    </div>
                ) : (
                <div ref={scroller} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
                    {status.isLoading || chat.loading ? (
                        <div className="space-y-3"><Skeleton className="ml-auto h-9 w-2/3" /><Skeleton className="h-24 w-full" /></div>
                    ) : st && !st.configured ? (
                        <Notice title="Connect an AI provider first">
                            The assistant runs on your organization's own OpenAI or Anthropic (Claude) key.{" "}
                            {st.can_manage_integrations ? <Link to={Routes.admin.integrations} className="text-info hover:underline">Connect one in Integrations</Link> : "Ask an admin to connect one in Admin → Integrations."}
                        </Notice>
                    ) : st?.spend_limit_reached ? (
                        <Notice title="Monthly AI spend limit reached">The AI connection reached its monthly spend limit. An admin can raise it in Admin → Integrations.</Notice>
                    ) : chat.messages.length === 0 ? (
                        <div className="pt-6 text-center">
                            <span className="mx-auto grid size-11 place-items-center rounded-xl bg-violet-soft text-violet"><Sparkles className="size-5" /></span>
                            <p className="mt-3 font-medium">How can I help?</p>
                            <p className="mx-auto mt-1 max-w-xs text-[13px] text-muted-foreground">Ask how to do something, or ask me to do it. I ask before I change anything, unless you set an action to Always allow.</p>
                            <div className="mt-5 flex flex-col gap-2">
                                {SUGGESTIONS.map((sug) => (
                                    <button key={sug} type="button" onClick={() => submit(sug)} className="rounded-lg border border-border bg-card px-3 py-2 text-left text-[13px] transition-colors hover:border-border-strong">{sug}</button>
                                ))}
                            </div>
                            <Link to={Routes.guide.root} target="_blank" className="mt-5 inline-block text-[12.5px] text-info hover:underline">Browse the Guide</Link>
                        </div>
                    ) : (
                        chat.messages.map((m) => <MessageView key={m.id} message={m} busy={chat.busy} onDecide={(callId, d, always) => chat.decide(m.id, callId, d, always)} />)
                    )}
                    {chat.busy && !chat.messages.some((m) => m.status === "STREAMING" && m.parts.length) && (
                        <div className="flex items-center gap-2 text-[13px] text-muted-foreground"><Loader2 className="size-3.5 animate-spin" /> Thinking…</div>
                    )}
                    {chat.error && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-[13px] text-danger">{chat.error}</p>}
                </div>
                )}

                <form
                    hidden={view === "permissions"}
                    className="flex-none border-t border-border p-3"
                    onSubmit={(e) => {
                        e.preventDefault();
                        submit();
                    }}
                >
                    <div className="flex items-end gap-2 rounded-xl border border-border bg-card p-2 focus-within:border-border-strong">
                        <textarea
                            ref={input}
                            value={text}
                            rows={1}
                            disabled={!!unavailable}
                            onChange={(e) => setText(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === "Enter" && !e.shiftKey) {
                                    e.preventDefault();
                                    submit();
                                }
                            }}
                            placeholder={waiting ? "Approve or cancel above, or type to do something else…" : "Ask anything about Logiqdev OS…"}
                            aria-label="Message the AI assistant"
                            className="max-h-40 min-h-[36px] flex-1 resize-none bg-transparent px-1.5 py-1.5 text-[14px] text-foreground outline-none placeholder:text-ash [field-sizing:content]"
                        />
                        {chat.busy ? (
                            <Button type="button" size="icon" variant="outline" aria-label="Stop" onClick={chat.stop}><Square className="size-3.5" /></Button>
                        ) : (
                            <Button type="submit" size="icon" aria-label="Send" disabled={!text.trim() || !!unavailable}><ArrowUp /></Button>
                        )}
                    </div>
                    <p className="mt-1.5 px-1 text-[11px] text-ash">AI can make mistakes. Check important details.</p>
                </form>
        </>
    );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <div className="rounded-xl border border-border bg-card p-4 text-[13px]">
            <p className="font-medium text-foreground">{title}</p>
            <p className="mt-1 text-muted-foreground">{children}</p>
        </div>
    );
}

function MessageView({ message, busy, onDecide }: { message: AssistantMessage; busy: boolean; onDecide: (callId: string, d: "approve" | "reject", alwaysAllow?: boolean) => void }) {
    if (message.role === "USER") {
        const text = message.parts.map((p) => (p.type === "text" ? p.text : "")).join("\n");
        return <div className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-[14px] text-primary-foreground">{text}</div>;
    }
    return (
        <div className="space-y-2">
            {message.parts.map((p, i) =>
                p.type === "text" ? (
                    p.text.trim() && <Markdown key={i} source={p.text} className="break-words text-[14px]" />
                ) : (
                    <AssistantToolCard key={p.id} call={p} disabled={busy} onDecide={(d, always) => onDecide(p.id, d, always)} />
                )
            )}
            {message.error && <p className="text-[13px] text-danger">{message.error}</p>}
        </div>
    );
}
