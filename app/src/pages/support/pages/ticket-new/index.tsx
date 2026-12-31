import { useNavigate, useSearchParams } from "react-router-dom";
import { MessagesSquare } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { TicketCreateForm } from "../../components/ticket-create-form";
import { SUPPORT_PATHS } from "../../support-paths";

/**
 * New ticket — /support/tickets/new?conversation=<id> (mockup 13-support `ticket-create`).
 * @perm support.tickets.create · assign others support.tickets.assign
 */
export default function NewTicketPage() {
    const [sp] = useSearchParams();
    const conversationId = sp.get("conversation") ?? undefined;
    const navigate = useNavigate();
    return (
        <Page width="narrow">
            <PageHeader back={{ to: SUPPORT_PATHS.tickets, label: "Tickets" }} title="New ticket" description="SLA timers start as soon as the ticket is created." />
            {conversationId && (
                <div className="mb-4 flex items-center gap-2 rounded-md border border-info/30 bg-info-soft px-3 py-2 text-[13px] text-foreground">
                    <MessagesSquare className="size-4 text-info" /> The ticket is linked to the conversation; requester and customer come from it.
                </div>
            )}
            <div className="rounded-lg border border-border bg-card p-4 md:p-5">
                <TicketCreateForm conversationId={conversationId} onCreated={(t) => navigate(SUPPORT_PATHS.ticket(t.reference))} onCancel={() => navigate(-1)} />
            </div>
        </Page>
    );
}
