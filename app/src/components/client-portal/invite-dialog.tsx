import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Users } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EntityPicker } from "@/components/ui/entity-picker";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { PortalContactStateOptions, PortalContactStateTone } from "@/config/constants/dropdowns/portal/portal.options";
import { useCustomerRoles, useInvitePortalUsers, usePortalClientContacts, usePortalClients } from "@/features/client-portal/hooks/use-client-portal";
import type { PortalClientContact } from "@/features/client-portal/interfaces/client-portal.interfaces";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { InviteResults } from "@/components/invitations/invite-results";
import type { InviteSendResult } from "@/interfaces/invitation/invitation.interface";
import { Routes } from "@/routes/routes";

const DEFAULT = "__default";

interface InviteDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Pre-selected client; the picker is hidden when given. */
    company?: { id: string; name: string } | null;
    /** Contact of `company` to tick from the start (e.g. opened from the CRM contact page). */
    contactId?: string;
}

const contactName = (c: PortalClientContact) => [c.first_name, c.last_name].filter(Boolean).join(" ");

/**
 * Invite people of a client to the portal (07 §2, 01 §79), from Client portal and from a CRM contact: pick the client's CRM contacts (their email comes from the
 * CRM) and a customer role for each. Creates Invitations with audience CUSTOMER_PORTAL. When the email could not be
 * sent the one-time links are shown to copy (shared InviteResults, same as admin invitations).
 * @perm portal.users.manage · @api GET /portal/admin/clients/:id/contacts · POST /portal/admin/invitations
 */
export function InviteDialog({ open, onOpenChange, company, contactId }: InviteDialogProps) {
    const roles = useCustomerRoles(open);
    const [search, setSearch] = useState("");
    const debouncedSearch = useDebouncedValue(search);
    const clients = usePortalClients({ search: debouncedSearch || undefined, limit: 20 }, open && !company);
    const invite = useInvitePortalUsers();
    const [companyId, setCompanyId] = useState<string | null>(company?.id ?? null);
    const contacts = usePortalClientContacts(companyId, open);
    /** contact id → role id (DEFAULT = the client's default portal role) for every ticked contact. */
    const [picked, setPicked] = useState<Record<string, string>>({});
    const [message, setMessage] = useState("");
    const [results, setResults] = useState<InviteSendResult[] | null>(null);

    useEffect(() => {
        if (open) {
            setCompanyId(company?.id ?? null);
            setPicked(contactId ? { [contactId]: DEFAULT } : {});
            setMessage("");
            setResults(null);
        }
    }, [open, company, contactId]);

    const invitable = (contacts.data ?? []).filter((c) => c.portal_state === "none");
    // A preselected contact who already uses the portal (or is invited) is never sent.
    const chosen = Object.entries(picked).filter(([id]) => invitable.some((c) => c.id === id));
    const count = chosen.length;
    const allPicked = invitable.length > 0 && invitable.every((c) => picked[c.id]);

    const toggle = (id: string, on: boolean) => setPicked((p) => {
        const next = { ...p };
        if (on) next[id] = next[id] ?? DEFAULT;
        else delete next[id];
        return next;
    });
    const toggleAll = (on: boolean) => setPicked(on ? Object.fromEntries(invitable.map((c) => [c.id, picked[c.id] ?? DEFAULT])) : {});

    const submit = () =>
        companyId &&
        invite.mutate(
            {
                company_id: companyId,
                invitees: chosen.map(([contact_id, role]) => ({ contact_id, ...(role !== DEFAULT && { role_id: role }) })),
                message: message || undefined,
            },
            // The dialog switches to the per-person results (no toast).
            { onSuccess: (r) => setResults(r.results) },
        );

    return (
        <Dialog open={open} onOpenChange={(o) => !invite.isPending && onOpenChange(o)}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle>{results ? "Invitations" : "Invite to the client portal"}</DialogTitle>
                    <DialogDescription>
                        {results ? "Links are shown only now. Each link works once and only for its email address." : company ? `Choose people from ${company.name}'s contacts. They get a link to create their portal account.` : "Choose a client, then the contacts to invite."}
                    </DialogDescription>
                </DialogHeader>
                {results ? (
                    <InviteResults results={results} alreadyMemberText="already uses the portal" />
                ) : (
                    <div className="space-y-4">
                        {!company && (
                            <div className="space-y-1.5">
                                <Label>Client</Label>
                                <EntityPicker items={(clients.data?.data ?? []).map((c) => ({ id: c.id, label: c.name }))} value={companyId} onChange={(v) => { setCompanyId(v); setPicked({}); }} onSearch={setSearch} loading={clients.isFetching} placeholder="Pick a client" ariaLabel="Client" />
                            </div>
                        )}
                        {companyId && (
                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                    <Label>Contacts</Label>
                                    {invitable.length > 1 && (
                                        <label className="flex items-center gap-2 text-xs text-muted-foreground">
                                            <Checkbox checked={allPicked} onCheckedChange={(v) => toggleAll(v === true)} aria-label="Select all contacts" /> Select all
                                        </label>
                                    )}
                                </div>
                                {contacts.isLoading ? (
                                    <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full rounded-md" />)}</div>
                                ) : contacts.error ? (
                                    <ErrorState error={contacts.error} onRetry={() => contacts.refetch()} />
                                ) : !contacts.data?.length ? (
                                    <EmptyState
                                        compact
                                        icon={Users}
                                        title="This client has no contacts"
                                        description="Add the people you want to invite as contacts of the company in the CRM."
                                        action={<Button size="sm" variant="outline" asChild><Link to={Routes.crm.company(companyId)}>Open company</Link></Button>}
                                    />
                                ) : (
                                    <ul className="divide-y divide-border-soft rounded-md border border-border">
                                        {contacts.data.map((c) => {
                                            const selectable = c.portal_state === "none";
                                            const on = selectable && !!picked[c.id];
                                            return (
                                                <li key={c.id} className="flex flex-col gap-2 p-2.5 sm:flex-row sm:items-center">
                                                    <label className="flex min-w-0 flex-1 items-center gap-2.5">
                                                        <Checkbox checked={on} disabled={!selectable} onCheckedChange={(v) => toggle(c.id, v === true)} aria-label={`Invite ${contactName(c)}`} />
                                                        <span className="min-w-0">
                                                            <span className="block truncate text-[13px] font-medium text-foreground">{contactName(c)}{c.job_title && <span className="font-normal text-muted-foreground"> · {c.job_title}</span>}</span>
                                                            <span className="block truncate text-xs text-muted-foreground">{c.email ?? "No email in the CRM"}</span>
                                                        </span>
                                                    </label>
                                                    {selectable ? (
                                                        <Select value={picked[c.id] ?? DEFAULT} onValueChange={(v) => setPicked((p) => ({ ...p, [c.id]: v }))} disabled={!on}>
                                                            <SelectTrigger className="h-8 w-full sm:w-48" aria-label={`Portal role for ${contactName(c)}`}><SelectValue /></SelectTrigger>
                                                            <SelectContent>
                                                                <SelectItem value={DEFAULT}>Default role</SelectItem>
                                                                {roles.data?.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}
                                                            </SelectContent>
                                                        </Select>
                                                    ) : (
                                                        <Badge variant={PortalContactStateTone[c.portal_state]} className="self-start sm:self-auto">{getDropdownOptionLabel(PortalContactStateOptions, c.portal_state)}</Badge>
                                                    )}
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </div>
                        )}
                        <div className="space-y-1.5">
                            <Label htmlFor="invite-message">Personal message</Label>
                            <Textarea id="invite-message" rows={2} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Optional" />
                        </div>
                    </div>
                )}
                <DialogFooter>
                    {results ? (
                        <>
                            <Button variant="ghost" onClick={() => { setResults(null); setPicked({}); }}>Invite more</Button>
                            <Button onClick={() => onOpenChange(false)}>Done</Button>
                        </>
                    ) : (
                        <>
                            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={invite.isPending}>Cancel</Button>
                            <Button onClick={submit} loading={invite.isPending} disabled={!companyId || !count}>
                                {count ? `Invite ${count} ${count === 1 ? "person" : "people"}` : "Send invitations"}
                            </Button>
                        </>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
