import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, Undo2 } from "lucide-react";
import { endOfDay, format, isToday, isYesterday, parseISO, startOfDay } from "date-fns";
import { Page, PageHeader } from "@/components/ui/page";
import { TableToolbar } from "@/components/ui/data-table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PersonAvatarImage, memberPickerItem } from "@/components/ui/member-avatar";
import { EntityPicker } from "@/components/ui/entity-picker";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import { useListParams } from "@/hooks/use-list-params";
import { useActivity, useActivityActors, useUndoActivity } from "@/features/notifications/hooks/use-notifications";
import type { ActivityItem } from "@/features/notifications/interfaces/notifications.interfaces";
import { personName } from "@/lib/format";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { ModuleFilterOptions, ModuleLabelOptions } from "@/config/constants/dropdowns/notifications/notification.options";
import { entityLink } from "@/lib/entity-link";
import { ChannelBadge, nonPersonActor } from "@/components/ui/channel-badge";
import { AccessChannelFilterOptions } from "@/config/constants/dropdowns/shared/access-channel.options";

const dayLabel = (iso: string) => {
    const d = parseISO(iso);
    return isToday(d) ? "Today" : isYesterday(d) ? "Yesterday" : format(d, "EEEE, d MMMM yyyy");
};

/**
 * /notifications/activity — organization activity feed (14 §7), scope-limited by the API.
 * @perm notifications.activity.read
 * @api GET /activity?module=&channel=&actor_membership_id=&from=&to=&search= · GET /activity/actors?search= · POST /activity/:id/undo
 * @mcp notifications_activity_read (same filters) · notifications_activity_undo
 * @ui Undo shows only on rows the API marks `undo` (registered inverse, caller holds its permission, record unchanged since).
 */
export default function ActivityPage() {
    const { params, setPage, search, setSearch, filters, setFilter, setFilters } = useListParams({ limit: 50 });
    const [actorSearch, setActorSearch] = useState("");
    const actors = useActivityActors(actorSearch);
    const undo = useUndoActivity();

    // URL keeps plain days and the member id; the API takes an inclusive local-day range as timestamps.
    const query = useMemo(() => {
        const { from, to, actor, ...rest } = params;
        const day = (v: unknown) => (typeof v === "string" ? parseISO(v) : undefined);
        const fromDay = day(from);
        const toDay = day(to);
        return {
            ...rest,
            ...(actor && { actor_membership_id: actor }),
            ...(fromDay && { from: startOfDay(fromDay).toISOString() }),
            ...(toDay && { to: endOfDay(toDay).toISOString() }),
        };
    }, [params]);
    const feed = useActivity(query);
    const actorItems = (actors.data ?? []).map((m) => memberPickerItem(m.id, m.user, m.status !== "ACTIVE" ? "Former" : ""));

    const groups = useMemo(() => {
        const out: { day: string; rows: ActivityItem[] }[] = [];
        for (const r of feed.data?.data ?? []) {
            const day = dayLabel(r.occurred_at);
            const last = out[out.length - 1];
            if (last?.day === day) last.rows.push(r);
            else out.push({ day, rows: [r] });
        }
        return out;
    }, [feed.data]);

    const pagination = feed.data?.pagination;

    return (
        <Page width="wide">
            <PageHeader title="Activity" description="What happened across the organization, limited to what you can see." />
            <TableToolbar search={search} onSearch={setSearch} placeholder="Search activity…">
                <Select value={filters.module ?? "all"} onValueChange={(v) => setFilter("module", v)}>
                    <SelectTrigger className="h-8 w-full sm:w-44" aria-label="Filter by module"><SelectValue /></SelectTrigger>
                    <SelectContent>{ModuleFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={filters.channel ?? "all"} onValueChange={(v) => setFilter("channel", v)}>
                    <SelectTrigger className="h-8 w-full sm:w-36" aria-label="Filter by channel"><SelectValue /></SelectTrigger>
                    <SelectContent>{AccessChannelFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
                <EntityPicker
                    items={actorItems}
                    value={filters.actor ?? null}
                    onChange={(id) => setFilter("actor", id)}
                    onSearch={setActorSearch}
                    loading={actors.isFetching}
                    placeholder="All members"
                    noneLabel="All members"
                    searchPlaceholder="Search members…"
                    emptyText="No members found"
                    ariaLabel="Filter by member"
                    className="w-full sm:w-48"
                />
                <DateRangePicker
                    value={{ from: filters.from, to: filters.to }}
                    onChange={(r) => setFilters({ from: r.from, to: r.to })}
                    max={format(new Date(), "yyyy-MM-dd")}
                    className="w-full sm:w-60"
                    align="end"
                />
            </TableToolbar>
            <div className="overflow-hidden rounded-lg border border-border bg-card">
                {feed.isLoading ? (
                    <ListSkeleton rows={8} />
                ) : feed.error ? (
                    <ErrorState error={feed.error} onRetry={() => feed.refetch()} />
                ) : !groups.length ? (
                    <EmptyState icon={Activity} title="No activity for these filters" description="Activity is written by each module as people work." />
                ) : (
                    groups.map((g) => (
                        <div key={g.day}>
                            <div className="sticky top-0 border-b border-border bg-secondary/60 px-4 py-1.5 text-xs font-medium text-muted-foreground backdrop-blur">{g.day}</div>
                            {g.rows.map((r) => {
                                const href = entityLink(r.entity_type, r.entity_id);
                                const name = r.actor ? personName(r.actor.user) : nonPersonActor(r) ?? "System";
                                return (
                                    <div key={r.id} className="flex gap-3 border-b border-border-soft px-4 py-3 last:border-b-0">
                                        <PersonAvatarImage person={r.actor?.user ?? { display_name: name }} size="md" />
                                        <div className="min-w-0 flex-1">
                                            <p className="text-[13px] text-body">
                                                <span className="font-medium text-foreground">{name}</span>{" "}
                                                {r.summary.startsWith(name) ? r.summary.slice(name.length).trim() : r.summary}
                                            </p>
                                            <div className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                                                <span className="tabular">{format(parseISO(r.occurred_at), "HH:mm")}</span>
                                                <span>· {getDropdownOptionLabel(ModuleLabelOptions, r.module)}</span>
                                                <ChannelBadge info={r} className="before:content-['·'] before:mr-0.5" />
                                                {r.confirmed_by && <span>· confirmed by {personName(r.confirmed_by.user)}</span>}
                                                {r.entity_label && (href ? <Link to={href} className="truncate underline-offset-2 hover:text-foreground hover:underline">· {r.entity_label}</Link> : <span className="truncate">· {r.entity_label}</span>)}
                                            </div>
                                        </div>
                                        {r.undo && (
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                className="shrink-0 self-center"
                                                loading={undo.isPending && undo.variables === r.id}
                                                disabled={undo.isPending}
                                                onClick={() => undo.mutate(r.id)}
                                                aria-label={`${r.undo.label}: ${r.summary}`}
                                            >
                                                {!(undo.isPending && undo.variables === r.id) && <Undo2 />} {r.undo.label}
                                            </Button>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    ))
                )}
                {pagination && pagination.total_pages > 1 && (
                    <div className="flex justify-center border-t border-border px-3 py-2 sm:justify-end">
                        <Pagination currentPage={pagination.page} totalPages={pagination.total_pages} onPageChange={setPage} />
                    </div>
                )}
            </div>
        </Page>
    );
}
