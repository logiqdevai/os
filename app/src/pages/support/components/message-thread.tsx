import type { ReactNode } from "react";
import { Bot, Lock, MessagesSquare, PhoneIncoming, PhoneOutgoing, Zap } from "lucide-react";
import { EmptyState } from "@/components/ui/states";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { cn } from "@/lib/utils";
import { formatDateTime, personName } from "@/lib/format";
import type { SupportMessage, OutgoingMessage } from "@/features/support/interfaces/support.interfaces";
import { formatCallDuration } from "@/config/constants/dropdowns/support/support.options";

/**
 * Conversation thread for agents: customer messages left, agent replies right, internal notes highlighted
 * (warning tone + lock) so they are never mistaken for public replies; system events centered. Logged phone calls carry
 * an "Incoming / Outgoing call · duration" label (their notes were never sent to the customer).
 * Messages the agent just sent show at once ("Sending…"); a refused one stays with "Not sent · Retry · Discard".
 */
export function MessageThread({ messages, onRetry, onDiscard, messageActions }: { messages: (SupportMessage | OutgoingMessage)[]; onRetry?: (m: OutgoingMessage) => void; onDiscard?: (m: OutgoingMessage) => void; /** Shown next to a stored message's time (on hover on desktop; always on touch screens). */ messageActions?: (m: SupportMessage) => ReactNode }) {
    if (!messages.length) return <EmptyState compact icon={MessagesSquare} title="No messages yet" description="Write the first reply below." />;
    return (
        <ol className="space-y-4">
            {messages.map((m) => {
                if (m.kind === "SYSTEM") {
                    return (
                        <li key={m.id} className="text-center text-xs text-muted-foreground">
                            {m.body} · {formatDateTime(m.created_at)}
                        </li>
                    );
                }
                const local = "local_state" in m ? m : null;
                const fromCustomer = m.kind === "CUSTOMER";
                const note = m.kind === "INTERNAL_NOTE";
                const call = "call_direction" in m ? m.call_direction : null;
                const callLength = "call_duration_seconds" in m ? formatCallDuration(m.call_duration_seconds) : null;
                const auto = !!m.is_auto_reply;
                // Replies without a team member (the inbox's automatic reply, the AI agent) carry the sender name the API stored.
                const name = fromCustomer
                    ? m.author_name || (m.author_user ? personName(m.author_user) : m.author_email) || "Customer"
                    : m.kind === "AI_AGENT" ? m.author_name || "AI agent" : (m.author ? personName(m.author.user) : null) || m.author_name || (auto ? "Automatic reply" : "Team");
                return (
                    <li key={m.id} className={cn("group flex gap-2.5", !fromCustomer && "flex-row-reverse", local?.local_state === "sending" && "opacity-70")}>
                        {m.kind === "AI_AGENT" ? (
                            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-violet-soft text-violet"><Bot className="size-3.5" /></span>
                        ) : auto ? (
                            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-secondary text-muted-foreground"><Zap className="size-3.5" /></span>
                        ) : (
                            <MemberAvatar person={fromCustomer ? m.author_user ?? { display_name: name } : m.author?.user} size="sm" />
                        )}
                        <div className={cn("min-w-0 max-w-[85%] space-y-1", !fromCustomer && "items-end text-right")}>
                            <div className={cn("flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground", !fromCustomer && "justify-end")}>
                                <span className="font-medium text-foreground">{name}</span>
                                {note && <span className="inline-flex items-center gap-1 text-warning"><Lock className="size-3" /> Internal note</span>}
                                {auto && <span className="inline-flex items-center gap-1" title="Sent automatically when the conversation opened (inbox settings)"><Zap className="size-3" /> Automatic reply</span>}
                                {call && (
                                    <span className="inline-flex items-center gap-1 text-foreground" title="Logged call: the notes were not sent to the customer">
                                        {call === "INBOUND" ? <PhoneIncoming className="size-3" /> : <PhoneOutgoing className="size-3" />}
                                        {call === "INBOUND" ? "Incoming call" : "Outgoing call"}{callLength ? ` · ${callLength}` : ""}
                                    </span>
                                )}
                                {local?.local_state === "sending" ? <span role="status">Sending…</span> : local?.local_state === "failed" ? null : <span>{formatDateTime(m.created_at)}</span>}
                                {local?.local_state === "failed" && (
                                    <span role="alert" className="inline-flex items-center gap-1.5 text-danger">
                                        Not sent
                                        {onRetry && <button type="button" className="font-medium underline underline-offset-2 hover:text-foreground" onClick={() => onRetry(local)}>Retry</button>}
                                        {onDiscard && <button type="button" className="underline underline-offset-2 hover:text-foreground" onClick={() => onDiscard(local)}>Discard</button>}
                                    </span>
                                )}
                                {m.delivery_status === "FAILED" || m.delivery_status === "BOUNCED" ? <span className="text-danger" title={m.delivery_error ?? undefined}>Not delivered{m.delivery_error ? `: ${m.delivery_error}` : ""}</span> : null}
                                {m.delivery_status === "PENDING" ? <span>Sending email…</span> : null}
                                {!local && messageActions ? <span className="transition-opacity md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100 md:has-[[data-state=open]]:opacity-100">{messageActions(m as SupportMessage)}</span> : null}
                            </div>
                            <div
                                className={cn(
                                    "whitespace-pre-wrap break-words rounded-lg border px-3 py-2 text-left text-[13px] leading-relaxed",
                                    fromCustomer && "border-border bg-card text-foreground",
                                    m.kind === "AGENT" && "border-transparent bg-info-soft text-foreground",
                                    m.kind === "AI_AGENT" && "border-transparent bg-violet-soft text-foreground",
                                    note && "border-warning/40 bg-warning-soft text-foreground",
                                    local?.local_state === "failed" && "border-danger/50",
                                )}
                            >
                                {m.body}
                            </div>
                        </div>
                    </li>
                );
            })}
        </ol>
    );
}
