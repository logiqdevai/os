import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { EntityPicker, type PickerItem } from "@/components/ui/entity-picker";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { getApiErrorMessage } from "@/lib/api-error";
import { useMergeTicket, useTickets } from "@/features/support/hooks/use-support";
import type { TicketDetail } from "@/features/support/interfaces/support.interfaces";
import { SUPPORT_PATHS } from "../../../support-paths";

type Direction = "into" | "from";

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    ticket: TicketDetail;
}

/**
 * Merge two tickets (13 §2) — POST /support/tickets/:id/merge { into_ticket_id } · MCP support_tickets_merge.
 * @perm support.tickets.merge (and read access to both tickets).
 * "into": this ticket is merged into the picked one. "from": the picked ticket is merged into this one.
 * The merged ticket is closed, marked as a duplicate and hidden from lists; its conversations and followers move to
 * the surviving ticket. On success the page opens the surviving ticket. @audit ticket.merged
 */
export function MergeTicketDialog({ open, onOpenChange, ticket }: Props) {
    const navigate = useNavigate();
    const merge = useMergeTicket();
    const [direction, setDirection] = useState<Direction>("into");
    const [otherId, setOtherId] = useState<string | null>(null);
    const [search, setSearch] = useState("");
    const q = useDebouncedValue(search);
    // Lists already leave out merged and archived tickets; "all" includes resolved and closed ones.
    const tickets = useTickets({ search: q || undefined, limit: 20, state: "all" }, open);
    const rows = (tickets.data?.data ?? []).filter((x) => x.id !== ticket.id);
    const items: PickerItem[] = rows.map((x) => ({ id: x.id, label: `${x.reference} · ${x.subject}`, hint: x.status?.name }));
    // Remember the picked ticket's reference, since a later search may not return it.
    const picked = useRef<{ id: string; reference: string } | null>(null);
    const row = rows.find((x) => x.id === otherId);
    if (row) picked.current = { id: row.id, reference: row.reference };
    const other = otherId && picked.current?.id === otherId ? picked.current.reference : null;

    useEffect(() => {
        if (open) {
            merge.reset();
            setDirection("into");
            setOtherId(null);
            setSearch("");
        }
        // Only when the dialog opens.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, ticket.id]);

    const source = direction === "into" ? ticket.reference : other;
    const target = direction === "into" ? other : ticket.reference;

    const submit = () => {
        if (!otherId) return;
        const vars = direction === "into" ? { id: ticket.id, into_ticket_id: otherId } : { id: otherId, into_ticket_id: ticket.id };
        merge.mutate(vars, {
            onSuccess: (survivor) => {
                onOpenChange(false);
                if (survivor.reference !== ticket.reference) navigate(SUPPORT_PATHS.ticket(survivor.reference));
            },
        });
    };

    return (
        <Dialog open={open} onOpenChange={(o) => !merge.isPending && onOpenChange(o)}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Merge {ticket.reference}</DialogTitle>
                    <DialogDescription>Combine duplicate tickets about the same request. One ticket survives; the other is closed.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                    <RadioGroup value={direction} onValueChange={(v) => setDirection(v as Direction)} className="gap-2.5">
                        <label className="flex items-start gap-2.5 text-[13px]">
                            <RadioGroupItem value="into" className="mt-0.5" />
                            <span>
                                Merge this ticket into another
                                <span className="block text-xs text-muted-foreground">{ticket.reference} closes; the ticket you pick carries on.</span>
                            </span>
                        </label>
                        <label className="flex items-start gap-2.5 text-[13px]">
                            <RadioGroupItem value="from" className="mt-0.5" />
                            <span>
                                Merge another ticket into this one
                                <span className="block text-xs text-muted-foreground">The ticket you pick closes; {ticket.reference} carries on.</span>
                            </span>
                        </label>
                    </RadioGroup>
                    <div className="space-y-1.5">
                        <Label>{direction === "into" ? "Surviving ticket" : "Ticket to merge in"}</Label>
                        <EntityPicker
                            items={items}
                            value={otherId}
                            onChange={setOtherId}
                            onSearch={setSearch}
                            loading={tickets.isFetching}
                            placeholder="Search by reference, subject or customer"
                            searchPlaceholder="SUP-1042 or “checkout”"
                            emptyText={tickets.isError ? "Tickets could not be loaded" : "No other tickets found"}
                            ariaLabel={direction === "into" ? "Surviving ticket" : "Ticket to merge in"}
                        />
                    </div>
                    {source && target && (
                        <div className="rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-[13px] text-foreground">
                            <p className="font-medium">
                                {source} will be merged into {target}.
                            </p>
                            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
                                <li>{source} is closed (its SLA timers stop), marked as a duplicate of {target} and hidden from ticket lists.</li>
                                <li>Its conversations (customer messages and internal notes) and its followers are added to {target}.</li>
                                <li>Linked tasks and fields stay on {source}; it can still be opened from {target}.</li>
                                <li>This cannot be undone.</li>
                            </ul>
                        </div>
                    )}
                </div>
                {merge.error && <p role="alert" className="text-[13px] text-danger">{getApiErrorMessage(merge.error)}</p>}
                <DialogFooter>
                    <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={merge.isPending}>Cancel</Button>
                    <Button variant="destructive" onClick={submit} loading={merge.isPending} disabled={!otherId}>Merge tickets</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
