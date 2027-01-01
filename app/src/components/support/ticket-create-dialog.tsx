import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { TicketListItem } from "@/features/support/interfaces/support.interfaces";
import { TicketCreateForm, type TicketCreateDefaults } from "./ticket-create-form";

/**
 * The shared ticket form (New ticket page) in a dialog, prefilled from where it is opened (e.g. a CRM contact).
 * @perm support.tickets.create · assigning needs support.tickets.assign
 * @api POST /support/tickets
 */
export function TicketCreateDialog({ open, onOpenChange, defaults, onCreated }: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    defaults?: TicketCreateDefaults;
    onCreated?: (ticket: TicketListItem) => void;
}) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>New ticket</DialogTitle>
                    <DialogDescription>SLA timers start as soon as the ticket is created.</DialogDescription>
                </DialogHeader>
                {open && (
                    <TicketCreateForm
                        defaults={defaults}
                        onCancel={() => onOpenChange(false)}
                        onCreated={(t) => { onOpenChange(false); onCreated?.(t); }}
                    />
                )}
            </DialogContent>
        </Dialog>
    );
}
