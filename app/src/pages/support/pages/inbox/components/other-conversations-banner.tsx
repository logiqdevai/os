import { useState } from "react";
import { Link } from "react-router-dom";
import { GitMerge, MessagesSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { Can } from "@/components/access/can";
import { formatRelative } from "@/lib/format";
import { useMergeConversation } from "@/features/support/hooks/use-support";
import type { ConversationDetail } from "@/features/support/interfaces/support.interfaces";
import { ConversationStatusBadge } from "../../../components/support-badges";
import { SUPPORT_PATHS } from "../../../support-paths";

type Other = ConversationDetail["other_open_conversations"][number];

/**
 * Hint above the thread: the same customer has other open conversations (e.g. they wrote again with a new subject).
 * Each can be opened, or merged into this one (its messages and tickets move here and it is resolved).
 */
export function OtherConversationsBanner({ conversation: c }: { conversation: ConversationDetail }) {
    const merge = useMergeConversation();
    const [pending, setPending] = useState<Other | null>(null);
    const others = c.other_open_conversations ?? [];
    if (!others.length || c.merged_into) return null;
    const who = c.customer_name || c.customer_email || "This customer";

    return (
        <div role="status" className="mb-4 rounded-md border border-info/30 bg-info-soft px-3 py-2 text-[13px] text-foreground">
            <div className="flex items-center gap-1.5 font-medium">
                <MessagesSquare className="size-3.5 text-info" />
                {who} has {others.length} other open conversation{others.length === 1 ? "" : "s"}
            </div>
            <ul className="mt-1.5 space-y-1">
                {others.map((o) => (
                    <li key={o.id} className="flex flex-wrap items-center gap-2">
                        <Link to={SUPPORT_PATHS.conversation(o.id)} className="min-w-0 flex-1 truncate text-info hover:underline">{o.subject || "No subject"}</Link>
                        <ConversationStatusBadge status={o.status} />
                        <span className="text-xs text-muted-foreground">{formatRelative(o.last_message_at ?? o.created_at)}</span>
                        <Can permission="support.conversations.update">
                            <Button size="sm" variant="outline" className="h-7" onClick={() => setPending(o)}><GitMerge /> Merge here</Button>
                        </Can>
                    </li>
                ))}
            </ul>
            <ConfirmationDialog
                isOpen={!!pending}
                onClose={() => setPending(null)}
                onConfirm={() => pending && merge.mutate({ id: pending.id, into_conversation_id: c.id }, { onSuccess: () => setPending(null) })}
                isLoading={merge.isPending}
                title="Merge into this conversation?"
                description={`The messages and tickets of "${pending?.subject || "No subject"}" move here, and that conversation is resolved. This cannot be undone.`}
                confirmText="Merge"
            />
        </div>
    );
}
