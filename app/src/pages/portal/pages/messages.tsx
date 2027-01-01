import { useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { MessagesSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/ui/states";
import { useDiscardPortalOutgoing, usePortalConversation, usePortalConversations, usePortalOutbox, usePostPortalMessage, useStartPortalConversation } from "@/features/portal/hooks/use-portal";
import { usePortalThreadLive } from "@/features/portal/hooks/use-portal-live";
import { usePortal } from "../components/portal-context";
import { PortalCard, PortalThread } from "../components/portal-ui";
import { SupportHeader } from "../components/support-tabs";
import { Routes } from "@/routes/routes";


/**
 * Customer messages — /portal/messages (mockup 07-portal `cp-messages`). @perm portal.conversations.participate
 * One chat per company: opens it directly. Before the first message there is no chat yet (the agency's inbox gets no
 * empty chats): an empty state and the message box; sending creates the chat and opens it.
 */
export function PortalMessagesPage() {
    const list = usePortalConversations({ limit: 50 });
    const start = useStartPortalConversation();
    const navigate = useNavigate();
    const [body, setBody] = useState("");
    if (list.isLoading) return <PageSkeleton />;
    if (list.error) return <ErrorState error={list.error} onRetry={() => list.refetch()} />;
    const chat = list.data?.data.find((c) => c.channel_type === "PORTAL");
    if (chat) return <Navigate to={Routes.portal.message(chat.id)} replace />;
    const send = () => start.mutate({ body: body.trim() }, { onSuccess: (c) => navigate(Routes.portal.message(c.id), { replace: true }) });
    return (
        <>
            <SupportHeader tab="messages" />
            <div className="max-w-3xl">
            <EmptyState card icon={MessagesSquare} title="No messages yet" description="Write to the team below. Everyone from your company sees this chat, and the team usually replies within a working day." className="mb-4" />
            <MessageBox value={body} onChange={setBody} onSend={send} sending={start.isPending} />
            </div>
        </>
    );
}

/** Message box under a chat: Send, or Ctrl/⌘ + Enter. */
function MessageBox({ value, onChange, onSend, sending = false }: { value: string; onChange: (v: string) => void; onSend: () => void; sending?: boolean }) {
    return (
        <PortalCard>
            <Textarea rows={3} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Write a message…" aria-label="Message" onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && value.trim() && !sending) { e.preventDefault(); onSend(); } }} />
            <div className="mt-2 flex justify-end"><Button onClick={onSend} loading={sending} disabled={!value.trim()}>Send</Button></div>
        </PortalCard>
    );
}

/** One conversation — /portal/messages/:id. Marks it read. */
export function PortalConversationPage() {
    const { id } = useParams();
    const { session } = usePortal();
    const conv = usePortalConversation(id);
    usePortalThreadLive({ conversation_id: id });
    const post = usePostPortalMessage();
    const outbox = usePortalOutbox(id);
    const discard = useDiscardPortalOutgoing();
    const [body, setBody] = useState("");
    if (conv.isLoading) return <PageSkeleton />;
    if (conv.error || !conv.data) return <ErrorState error={conv.error} onRetry={() => conv.refetch()} />;
    const c = conv.data;
    // The message shows in the thread at once; the box clears right away (a refused message keeps Retry in the thread).
    const send = () => { post.mutate({ id: c.id, body: body.trim() }); setBody(""); };
    return (
        <>
            <SupportHeader tab="messages" />
            <div className="max-w-3xl">
            <PortalCard className="mb-4"><PortalThread messages={[...c.messages, ...outbox]} agencyName={session.organization?.display_name ?? "The team"} onRetry={(m) => post.mutate({ id: c.id, body: m.body, local_id: m.id })} onDiscard={(m) => discard(c.id, m.id)} /></PortalCard>
            <MessageBox value={body} onChange={setBody} onSend={send} />
            </div>
        </>
    );
}
