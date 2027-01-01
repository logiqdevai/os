import { KeyValueList } from "@/components/ui/page";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ErrorState, ListSkeleton } from "@/components/ui/states";
import { useAuditEvent } from "@/features/admin/audit/hooks/use-audit";
import { AuditActorTypeFormOptions } from "@/config/constants/dropdowns/admin/developer-form.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { eventLabel } from "@/lib/event-label";
import { humanizeKey } from "@/lib/humanize";
import { AccessChannelFormOptions } from "@/config/constants/dropdowns/shared/access-channel.options";
import { formatDateTime, personName } from "@/lib/format";
import { AuditOutcomeBadge } from "@/pages/admin/components/status-badges";

/** One audit event: actor, resource, outcome, before/after metadata and related events on the same resource. */
export function AuditEventSheet({ id, onClose, onOpen }: { id: string | null; onClose: () => void; onOpen: (id: string) => void }) {
    const event = useAuditEvent(id);
    const e = event.data;
    return (
        <Sheet open={!!id} onOpenChange={(o) => !o && onClose()}>
            <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
                <SheetHeader>
                    <SheetTitle>{e ? eventLabel(e.event_type) : "Audit event"}</SheetTitle>
                    <SheetDescription>{e ? <><code className="text-xs">{e.event_type}</code> · {formatDateTime(e.created_at)}</> : "Loading…"}</SheetDescription>
                </SheetHeader>
                <div className="mt-4 space-y-5">
                    {event.isPending && <ListSkeleton rows={5} className="p-0" />}
                    {event.error && <ErrorState error={event.error} />}
                    {e && (
                        <>
                            <KeyValueList columns={2} items={[
                                { label: "Outcome", value: <AuditOutcomeBadge outcome={e.outcome} /> },
                                { label: "Actor type", value: getDropdownOptionLabel(AuditActorTypeFormOptions, e.actor_type) },
                                { label: "Actor", value: e.actor_user ? personName(e.actor_user) : e.actor_service_account?.name ?? null },
                                { label: "Channel", value: getDropdownOptionLabel(AccessChannelFormOptions, e.channel) },
                                { label: "API key", value: e.api_key ? <span>{e.api_key.name} <code className="text-xs">{e.api_key.key_prefix}…</code></span> : null },
                                { label: "MCP tool", value: e.mcp_tool_name ? <code className="text-xs">{e.mcp_tool_name}</code> : null },
                                { label: "MCP client", value: e.mcp_client_name },
                                { label: "Confirmed by", value: e.confirmed_by ? personName(e.confirmed_by) : null },
                                { label: "Resource", value: e.resource_type ? humanizeKey(e.resource_type) : null },
                                { label: "Resource id", value: e.resource_id ? <code className="text-xs">{e.resource_id}</code> : null },
                                { label: "IP address", value: e.ip_address },
                                { label: "Branch", value: e.branch_id ? <code className="text-xs">{e.branch_id.slice(0, 8)}</code> : "Organization-wide" },
                            ]} />
                            <div className="space-y-1.5">
                                <div className="text-xs text-muted-foreground">Details</div>
                                <pre className="max-h-80 overflow-auto rounded-md border border-border bg-secondary p-3 text-xs text-foreground">{JSON.stringify(e.metadata ?? {}, null, 2)}</pre>
                            </div>
                            {e.related.length > 0 && (
                                <div className="space-y-1.5">
                                    <div className="text-xs text-muted-foreground">Other events on this resource</div>
                                    <ul className="divide-y divide-border-soft rounded-md border border-border">
                                        {e.related.map((r) => (
                                            <li key={r.id}>
                                                <button type="button" onClick={() => onOpen(r.id)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-border-soft">
                                                    <span className="truncate text-xs text-foreground">{eventLabel(r.event_type)}</span>
                                                    <span className="flex-none text-xs text-muted-foreground">{formatDateTime(r.created_at)}</span>
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </SheetContent>
        </Sheet>
    );
}
