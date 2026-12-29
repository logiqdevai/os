import { useState } from "react";
import { Pause, Play, Plus, Trash2 } from "lucide-react";
import { Section } from "@/components/ui/page";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import { formatDateTime } from "@/lib/format";
import { KeywordPauseOptions } from "@/config/constants/dropdowns/notifications/notification.options";
import {
    useCreateNotificationKeyword, useDeleteNotificationKeyword, useNotificationKeywords, useUpdateNotificationKeyword,
} from "@/features/notifications/hooks/use-notification-keywords";
import type { NotificationKeyword } from "@/features/notifications/interfaces/notification-keywords.interfaces";

/**
 * "Keywords" (14 §6, 12 §32): notify me when a word or phrase is said in a channel I am in — even without an @mention.
 * Only the member sees their keywords; the notification names the keyword to them alone. End-to-end encrypted messages
 * and 1:1 direct messages are never matched (the server cannot read them / they already notify).
 * @perm notifications.preferences.manage_own · @api GET/POST /notifications/preferences/keywords · PATCH/DELETE …/keywords/:id
 * @mcp notifications_keywords_list / _create / _update / _delete
 * @states loading · empty · error · limit reached
 */
export function KeywordSubscriptions() {
    const q = useNotificationKeywords();
    const create = useCreateNotificationKeyword();
    const update = useUpdateNotificationKeyword();
    const remove = useDeleteNotificationKeyword();
    const [keyword, setKeyword] = useState("");
    const [wholeWord, setWholeWord] = useState(true);
    const [caseSensitive, setCaseSensitive] = useState(false);
    const rows = q.data?.data ?? [];
    const limit = q.data?.limit ?? 50;
    const full = rows.length >= limit;
    const trimmed = keyword.trim();
    const duplicate = rows.some((r) => r.keyword.toLowerCase() === trimmed.toLowerCase());
    const valid = trimmed.length >= 2 && trimmed.length <= 60 && !duplicate && !full;

    const add = () => {
        if (!valid) return;
        create.mutate({ keyword: trimmed, match_whole_word: wholeWord, case_sensitive: caseSensitive }, { onSuccess: () => setKeyword("") });
    };
    const pause = (k: NotificationKeyword, hours: number) =>
        update.mutate({ id: k.id, disabled_until: new Date(Date.now() + hours * 3_600_000).toISOString(), optimistic: { active: false } });
    const patch = (k: NotificationKeyword, body: Partial<NotificationKeyword>) => {
        const next = { ...k, ...body };
        const paused = !!next.disabled_until && new Date(next.disabled_until) > new Date();
        update.mutate({ id: k.id, ...body, optimistic: { active: next.is_enabled && !paused } });
    };

    return (
        <Section title="Keywords" description="Get notified when someone mentions a word or phrase in a channel you are in. Only you see your keywords.">
            <div className="overflow-hidden rounded-lg border border-border bg-card">
                <form className="flex flex-col gap-3 border-b border-border-soft px-4 py-3" onSubmit={(e) => { e.preventDefault(); add(); }}>
                    <div className="flex flex-col gap-2 sm:flex-row">
                        <Input
                            value={keyword}
                            onChange={(e) => setKeyword(e.target.value)}
                            placeholder={full ? `You have reached ${limit} keywords` : "e.g. invoice, outage, Acme"}
                            maxLength={60}
                            disabled={full}
                            aria-label="New keyword"
                            aria-invalid={duplicate}
                            className="sm:flex-1"
                        />
                        <Button type="submit" disabled={!valid} loading={create.isPending}><Plus /> Add keyword</Button>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-foreground">
                        <label className="flex items-center gap-2"><Checkbox checked={wholeWord} onCheckedChange={(v) => setWholeWord(v === true)} /> Whole word only</label>
                        <label className="flex items-center gap-2"><Checkbox checked={caseSensitive} onCheckedChange={(v) => setCaseSensitive(v === true)} /> Match case</label>
                        {duplicate && <span className="text-xs text-danger">You already follow this keyword.</span>}
                    </div>
                </form>
                {q.isLoading ? (
                    <ListSkeleton rows={3} />
                ) : q.error ? (
                    <ErrorState error={q.error} onRetry={() => q.refetch()} />
                ) : !rows.length ? (
                    <EmptyState compact title="No keywords yet" description="Add a product, customer or topic name to hear about it in your channels. Encrypted messages and direct messages are not matched." />
                ) : (
                    <ul>
                        {rows.map((k) => {
                            const paused = !!k.disabled_until && new Date(k.disabled_until) > new Date();
                            return (
                                <li key={k.id} className="flex flex-col gap-2 border-b border-border-soft px-4 py-3 last:border-b-0 sm:flex-row sm:items-center">
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="truncate text-[13px] font-medium text-foreground">{k.keyword}</span>
                                            {paused && k.is_enabled && <Badge variant="warning">Paused until {formatDateTime(k.disabled_until!)}</Badge>}
                                            {!k.is_enabled && <Badge variant="neutral">Off</Badge>}
                                        </div>
                                        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                                            <label className="flex items-center gap-1.5"><Checkbox checked={k.match_whole_word} onCheckedChange={(v) => patch(k, { match_whole_word: v === true })} aria-label={`Whole word only for ${k.keyword}`} /> Whole word</label>
                                            <label className="flex items-center gap-1.5"><Checkbox checked={k.case_sensitive} onCheckedChange={(v) => patch(k, { case_sensitive: v === true })} aria-label={`Match case for ${k.keyword}`} /> Match case</label>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-1">
                                        {paused ? (
                                            <Button variant="ghost" size="sm" onClick={() => patch(k, { disabled_until: null })}><Play /> Resume</Button>
                                        ) : (
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" size="sm" disabled={!k.is_enabled}><Pause /> Pause</Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    {KeywordPauseOptions.map((o) => <DropdownMenuItem key={o.id} onSelect={() => pause(k, o.id)}>{o.label}</DropdownMenuItem>)}
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        )}
                                        <Switch checked={k.is_enabled} onCheckedChange={(v) => patch(k, { is_enabled: v })} aria-label={`Notify me about ${k.keyword}`} />
                                        <Button variant="ghost" size="icon-sm" aria-label={`Delete ${k.keyword}`} onClick={() => remove.mutate(k.id)}><Trash2 /></Button>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        </Section>
    );
}
