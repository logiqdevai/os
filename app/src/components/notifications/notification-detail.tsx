import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { Archive, ArchiveRestore, ArrowUpRight, Bell, Mail } from "lucide-react";
import { KeyValueList } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useNotificationAction, useUpdateNotification } from "@/features/notifications/hooks/use-notifications";
import type { NotificationItem } from "@/features/notifications/interfaces/notifications.interfaces";
import { formatDateTime, personName } from "@/lib/format";
import { recordTarget } from "@/lib/entity-link";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { ModuleLabelOptions, NotificationCategoryFormOptions, NotificationPriorityFormOptions } from "@/config/constants/dropdowns/notifications/notification.options";
import { CATEGORY_ICON } from "@/components/notifications/notification-row";

/** Marks a notification read the first time it is shown (page or modal). */
export function useMarkReadOnView(n: NotificationItem | undefined) {
    const update = useUpdateNotification();
    const marked = useRef(new Set<string>());
    useEffect(() => {
        if (n && !n.read_at && !marked.current.has(n.id)) {
            marked.current.add(n.id);
            update.mutate({ id: n.id, read: true });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [n?.id, n?.read_at]);
}

/** Required / Important / Critical badges next to the title. */
export function NotificationBadges({ n }: { n: NotificationItem }) {
    return (
        <>
            {n.is_mandatory && <Badge variant="neutral">Required</Badge>}
            {(n.priority === "IMPORTANT" || n.priority === "CRITICAL") && <Badge variant={n.priority === "CRITICAL" ? "danger" : "warning"}>{getDropdownOptionLabel(NotificationPriorityFormOptions, n.priority)}</Badge>}
        </>
    );
}

/** Mark unread and archive / move to inbox. */
export function NotificationStateActions({ n }: { n: NotificationItem }) {
    const update = useUpdateNotification();
    return (
        <>
            <Button variant="outline" size="sm" onClick={() => update.mutate({ id: n.id, read: false })} disabled={!n.read_at}><Mail /> Mark unread</Button>
            {n.archived_at ? (
                <Button variant="outline" size="sm" onClick={() => update.mutate({ id: n.id, archived: false })}><ArchiveRestore /> Move to inbox</Button>
            ) : (
                <Button variant="outline" size="sm" onClick={() => update.mutate({ id: n.id, archived: true })}><Archive /> Archive</Button>
            )}
        </>
    );
}

/**
 * One notification's content, shared by /notifications/:id and the app bar modal: body, inline actions, the button to the
 * related record ("Open deal", from lib/entity-link) and the details. `onNavigate` runs when the record link is followed
 * (the modal closes itself).
 * @api POST /notifications/:id/actions
 */
export function NotificationDetail({ n, onNavigate }: { n: NotificationItem; onNavigate?: () => void }) {
    const act = useNotificationAction();
    const Icon = CATEGORY_ICON[n.category] ?? Bell;
    const actions = Array.isArray(n.actions) && n.requires_action && !n.action_taken ? n.actions : [];
    const target = recordTarget(n);

    return (
        <div className="space-y-5">
            <div className="flex items-start gap-3">
                <div className="grid size-9 shrink-0 place-items-center rounded-md border border-border bg-secondary text-muted-foreground"><Icon className="size-4" /></div>
                <div className="min-w-0 space-y-2">
                    {n.body ? <p className="whitespace-pre-wrap text-sm text-body">{n.body}</p> : <p className="text-sm text-muted-foreground">No additional details.</p>}
                    {n.action_taken && <Badge variant="success">Handled {n.action_taken_at ? `· ${formatDateTime(n.action_taken_at)}` : ""}</Badge>}
                </div>
            </div>
            {(actions.length > 0 || target) && (
                <div className="flex flex-wrap gap-2">
                    {actions.map((a) => (
                        <Button key={a.key} variant={a.style === "primary" ? "default" : a.style === "danger" ? "destructive" : "outline"} loading={act.isPending} onClick={() => act.mutate({ id: n.id, action: a.key })}>{a.label}</Button>
                    ))}
                    {target && (
                        <Button variant={actions.length ? "outline" : "default"} asChild>
                            <Link to={target.href} onClick={onNavigate}>{target.label} <ArrowUpRight /></Link>
                        </Button>
                    )}
                </div>
            )}
            <KeyValueList
                items={[
                    { label: "From", value: n.actor ? personName(n.actor.user) : "System" },
                    { label: "Module", value: getDropdownOptionLabel(ModuleLabelOptions, n.module) },
                    { label: "Category", value: getDropdownOptionLabel(NotificationCategoryFormOptions, n.category) },
                    { label: "Received", value: formatDateTime(n.created_at) },
                    { label: "Record", value: n.entity_label },
                    { label: "Event", value: n.event_type?.name },
                ]}
            />
            {target && <p className="text-xs text-muted-foreground">Opening the record checks your access again; if you no longer have access, the notification stays readable here.</p>}
        </div>
    );
}
