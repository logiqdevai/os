import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ChevronLeft, HelpCircle, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Pagination } from "@/components/ui/pagination";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { formatNumber } from "@/lib/format";
import { useDirectory, useMessageSearch, useMyChannels } from "@/features/messaging/hooks/use-messaging";
import { useMessaging } from "../components/messaging-context";
import { SearchFilterBar } from "../components/search/search-filters";
import { SearchResultCard } from "../components/search/search-result";
import { MessagesPaths } from "../messages-paths";
import { EMPTY_SEARCH, applyModifiers, filtersFromParams, filtersToApi, filtersToParams, hasFilters, highlightTerms, isSearchable, type MessageSearchFilters } from "../utils/message-search";

const PAGE_SIZE = 20;

/** Typed modifiers (also listed in the Guide article "Find mentions, saved messages and search"). */
const SEARCH_TIPS: [string, string][] = [
    ['"exact phrase"', "Messages with these words in this order"],
    ["-word", "Leave out messages with this word"],
    ["from:@name", "Sent by a person (from:me for yours)"],
    ["in:#channel", "In a channel or DM (in:dms for all DMs)"],
    ["mentions:@name", "Mentions a person"],
    ["has:link · has:file", "Also has:reaction, has:pin, has:record"],
    ["is:thread · is:saved", "Thread messages, or ones you saved"],
    ["before: · after: · on:", "A date as YYYY-MM-DD"],
    ["during:today", "Also yesterday, week, month"],
];

function SearchTips() {
    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Search tips"><HelpCircle /></Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80">
                <div className="mb-2 text-sm font-semibold text-foreground">Search tips</div>
                <dl className="space-y-1.5 text-xs">
                    {SEARCH_TIPS.map(([k, v]) => (
                        <div key={k} className="flex gap-3">
                            <dt className="w-36 shrink-0 font-mono text-foreground">{k}</dt>
                            <dd className="text-muted-foreground">{v}</dd>
                        </div>
                    ))}
                </dl>
                <p className="mt-2 text-xs text-muted-foreground">End-to-end encrypted messages are not searched here. Use the search inside the conversation instead.</p>
            </PopoverContent>
        </Popover>
    );
}

/**
 * /messages/search — 12 §30 message search: text with "phrases", -exclusions and typed modifiers, and filters (From,
 * In, Includes me, Has a link, Threads only, date, More: files, reactions, pinned, records, saved, channels or DMs).
 * Every filter is in the URL, so a search can be shared or bookmarked. Results open the conversation at the message.
 * @perm messaging.messages.read · @api GET /messaging/search · @mcp messaging_messages_search
 * @states empty (nothing typed) · loading · error · no results · results with total and pages
 */
export default function SearchPage() {
    const [sp, setSp] = useSearchParams();
    const navigate = useNavigate();
    const { myMembershipId } = useMessaging();
    const people = useDirectory();
    const channels = useMyChannels();
    const urlFilters = useMemo(() => filtersFromParams(sp), [sp]);
    const page = Math.max(1, Number(sp.get("page")) || 1);
    const [text, setText] = useState(urlFilters.q);
    const inputRef = useRef<HTMLInputElement>(null);
    usePageMetadata({ title: "Search messages" });

    // Back/forward or a link changed the URL: show its text.
    useEffect(() => setText(urlFilters.q), [urlFilters.q]);

    const lookups = useMemo(() => ({ people: people.data?.data ?? [], channels: channels.data?.data ?? [], myMembershipId }), [people.data, channels.data, myMembershipId]);
    /** Modifiers still in the text (typed but not yet submitted) already apply. */
    const effective = useMemo(() => applyModifiers(urlFilters, lookups), [urlFilters, lookups]);
    const searchable = isSearchable(effective);
    const search = useMessageSearch(filtersToApi(effective, page, PAGE_SIZE), searchable);

    const commit = (next: MessageSearchFilters, replace = false) => setSp(filtersToParams(next), { replace });

    // Typing searches after a short pause (the URL keeps the raw text); Enter also turns modifiers into filters.
    useEffect(() => {
        if (text === urlFilters.q) return;
        // Read the latest URL when the timer fires: Enter or a filter may have changed it meanwhile.
        // (React Router's functional setSearchParams sees the params of an older render, so read the location itself.)
        const t = setTimeout(() => {
            const latest = filtersFromParams(new URLSearchParams(window.location.search));
            if (latest.q !== text) setSp(filtersToParams({ ...latest, q: text }), { replace: true });
        }, 300);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [text]);

    const submit = () => {
        const next = applyModifiers({ ...urlFilters, q: text }, lookups);
        setText(next.q);
        commit(next);
    };

    const terms = search.data?.terms ?? highlightTerms(effective.q);
    const total = search.data?.pagination.total ?? 0;
    const channelName = (id: string) => {
        const c = lookups.channels.find((x) => x.id === id);
        return c ? (c.kind === "DIRECT" || c.kind === "GROUP_DIRECT" ? c.label : `#${c.name ?? c.label}`) : null;
    };
    const resultsFor = [effective.q, ...effective.in.map((id) => channelName(id)).filter(Boolean).map((n) => `in ${n}`)].filter(Boolean).join(" ");

    return (
        <div className="flex h-full min-w-0 flex-1 flex-col">
            <header className="shrink-0 border-b border-border px-2 pb-3 pt-2 md:px-4">
                <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); submit(); }}>
                    <Button type="button" variant="ghost" size="icon-sm" className="md:hidden" onClick={() => navigate(MessagesPaths.root)} aria-label="Back to channels"><ChevronLeft /></Button>
                    <div className="relative flex-1">
                        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            ref={inputRef}
                            autoFocus
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                            placeholder='Search messages — try "exact phrase", from:@name, in:#channel, has:link'
                            aria-label="Search messages"
                            className="h-10 pl-9 pr-9"
                        />
                        {text && (
                            <button type="button" className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground" onClick={() => { setText(""); commit({ ...urlFilters, q: "" }); inputRef.current?.focus(); }} aria-label="Clear text">
                                <X className="size-4" />
                            </button>
                        )}
                    </div>
                    <SearchTips />
                </form>
                <div className="mt-3">
                    <SearchFilterBar filters={effective} onChange={(f) => { setText(f.q); commit(f); }} people={lookups.people} channels={lookups.channels} myMembershipId={myMembershipId} />
                </div>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto">
                {!searchable ? (
                    <EmptyState icon={Search} title="Search your conversations" description="Type at least two characters or pick a filter. Only channels and direct messages you can read are searched." />
                ) : (
                    <div className="mx-auto max-w-4xl px-3 py-3 md:px-4">
                        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                            <h1 className="min-w-0 flex-1 truncate text-base font-semibold text-foreground">
                                {resultsFor ? <>Results for: <span className="font-bold">{resultsFor}</span></> : "Filtered messages"}
                            </h1>
                            <Select value={effective.sort} onValueChange={(v) => commit({ ...urlFilters, sort: v as "newest" | "oldest" })}>
                                <SelectTrigger className="h-8 w-36" aria-label="Sort"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="newest">Newest first</SelectItem>
                                    <SelectItem value="oldest">Oldest first</SelectItem>
                                </SelectContent>
                            </Select>
                            {(hasFilters(effective) || effective.q) && (
                                <Button variant="link" size="sm" className="px-0" onClick={() => { setText(""); commit(EMPTY_SEARCH); }}>Reset</Button>
                            )}
                        </div>
                        {search.data && <p className="mb-2 text-xs text-muted-foreground tabular">{formatNumber(total)} {total === 1 ? "result" : "results"}</p>}
                        {search.isPending ? (
                            <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-20 w-full rounded-lg" />)}</div>
                        ) : search.error ? (
                            <ErrorState error={search.error} onRetry={() => search.refetch()} />
                        ) : search.data.data.length === 0 ? (
                            <EmptyState icon={Search} title="No results" description="Try fewer words, another spelling or fewer filters. Encrypted messages are only searched inside their conversation." />
                        ) : (
                            <div className={search.isPlaceholderData ? "space-y-2 opacity-60 transition-opacity" : "space-y-2"}>
                                {search.data.data.map((m) => (
                                    <SearchResultCard key={m.id} message={m} terms={terms} channelLabel={m.channel.kind === "DIRECT" || m.channel.kind === "GROUP_DIRECT" ? lookups.channels.find((c) => c.id === m.channel_id)?.label : undefined} />
                                ))}
                                {search.data.pagination.total_pages > 1 && (
                                    <div className="pt-2">
                                        <Pagination
                                            currentPage={page}
                                            totalPages={search.data.pagination.total_pages}
                                            onPageChange={(p) => { const n = new URLSearchParams(sp); if (p > 1) n.set("page", String(p)); else n.delete("page"); setSp(n); }}
                                        />
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
