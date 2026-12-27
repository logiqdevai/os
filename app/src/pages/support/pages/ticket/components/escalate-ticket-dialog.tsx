import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EntityPicker } from "@/components/ui/entity-picker";
import { memberPickerItem } from "@/components/ui/member-avatar";
import { getApiErrorMessage } from "@/lib/api-error";
import { useAgents, useEscalateTicket } from "@/features/support/hooks/use-support";
import type { TicketDetail } from "@/features/support/interfaces/support.interfaces";

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    ticket: TicketDetail;
}

/**
 * Escalate a ticket (13 §2, §7) — POST /support/tickets/:id/escalate { to_membership_id?, note? } · MCP support_tickets_escalate.
 * @perm support.tickets.escalate
 * Raises the escalation level by one and stamps the time. Picking a member assigns the ticket to them and adds them as
 * a follower; the note is posted as an internal note ("Escalated: …") that mentions that member. @audit ticket.escalated
 */
export function EscalateTicketDialog({ open, onOpenChange, ticket }: Props) {
    const escalate = useEscalateTicket();
    const agents = useAgents(open);
    const [to, setTo] = useState<string | null>(null);
    const [note, setNote] = useState("");

    useEffect(() => {
        if (open) {
            escalate.reset();
            setTo(null);
            setNote("");
        }
        // Only when the dialog opens.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, ticket.id]);

    const next = ticket.escalation_level + 1;
    const submit = () => escalate.mutate({ id: ticket.id, to_membership_id: to ?? undefined, note: note.trim() || undefined }, { onSuccess: () => onOpenChange(false) });

    return (
        <Dialog open={open} onOpenChange={(o) => !escalate.isPending && onOpenChange(o)}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Escalate {ticket.reference}</DialogTitle>
                    <DialogDescription>
                        Raises the ticket to escalation level {next}
                        {ticket.escalation_level > 0 ? ` (now level ${ticket.escalation_level})` : ""} so the team can see it needs more attention.
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                    <div className="space-y-1.5">
                        <Label>Escalate to</Label>
                        <EntityPicker
                            items={(agents.data ?? []).map((a) => memberPickerItem(a.id, a.user))}
                            value={to}
                            onChange={setTo}
                            noneLabel="Nobody in particular"
                            placeholder="Nobody in particular"
                            ariaLabel="Escalate to"
                            loading={agents.isLoading}
                        />
                        <p className="text-xs text-muted-foreground">The member becomes the assignee and a follower of the ticket.</p>
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="escalate-note">Reason</Label>
                        <Textarea id="escalate-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} rows={4} placeholder="Why it needs more attention" />
                        <p className="text-xs text-muted-foreground">Posted as an internal note on the ticket. The customer does not see it.</p>
                    </div>
                </div>
                {escalate.error && <p role="alert" className="text-[13px] text-danger">{getApiErrorMessage(escalate.error)}</p>}
                <DialogFooter>
                    <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={escalate.isPending}>Cancel</Button>
                    <Button onClick={submit} loading={escalate.isPending}>Escalate</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
