import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AtSign, CornerDownLeft, Hash, Link2, Lock, LockKeyhole, MessageSquare, Search, User, Users, X } from "lucide-react";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useMessageSearch } from "@/features/messaging/hooks/use-messaging";
import type { ChannelDetail, Message } from "@/features/messaging/interfaces/messaging.interfaces";
import { useE2EE } from "../encryption/e2ee-context";
import { FilterChip } from "./search-filters";
import { SearchResultCard } from "./search-result";
import { EMPTY_SEARCH, filtersToApi, highlightTerms, isSearchable, matchesText, searchUrl, type MessageSearchFilters } from "@/pages/messages/utils/message-search";
import { Routes } from "@/routes/routes";

const PREVIEW = 5;
/** Encrypted messages decrypted on this device and searched locally (newest loaded first). */
const LOCAL_CAP = 400;

/**
 * Finds encrypted messages among the ones already loaded in this conversation, decrypting them on this device
 * (12 §56: the server never searches them). Applies the text, From and Threads only; other filters need the server.
 */
function useLocalMatches(messages: Message[], f: MessageSearchFilters, enabled: boolean) {
    const { status, decrypt } = useE2EE();
    const [hits, setHits] = useState<Message[]>([]);
    const candidates = useMemo(() => messages.filter((m) => m.is_encrypted && !m.deleted_at && m.encrypted).slice(-LOCAL_CAP).reverse(), [messages]);
    const q = f.q.trim();
    const key = `${q}|${f.from.join(",")}|${f.threads}`;
    useEffect(() => {
        if (!enabled || status !== "ready" || !candidates.length || (!q && !f.from.length && !f.threads)) return setHits([]);
        let alive = true;
        void (async () => {
            const out: Message[] = [];
            for (const m of candidates) {
                if (f.from.length && !f.from.includes(m.author?.membership_id ?? "")) continue;
                if (f.threads && !(m.reply_count > 0)) continue;
                if (q) {
                    const body = m.local_plain?.body ?? (await decrypt(m).then((r) => r.body).catch(() => null));
                    if (!body || !matchesText(body, q)) continue;
                }
                out.push(m);
                if (out.length >= PREVIEW) break;
            }
            if (alive) setHits(out);
        })();
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, candidates, enabled, status, decrypt]);
    return hits;
}

/**
 * 12 §30 — search inside the open conversation (header button or Ctrl/⌘+F), like Slack: the box starts scoped to this
 * conversation (remove the scope to search everywhere), quick filters, a live preview of matching messages, and Enter
 * for every result on the search page. Encrypted conversations also search the messages decrypted on this device.
 * @perm messaging.messages.read · @api GET /messaging/search?channel_ids=<id>&limit=5 · @route /messages/search?in=<id>
 */
export function ConversationSearch({ channel, messages, myMembershipId }: { channel: ChannelDetail; messages: Message[]; myMembershipId?: string | null }) {
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const [scoped, setScoped] = useState(true);
    const [text, setText] = useState("");
    const [debounced, setDebounced] = useState("");
    const [quick, setQuick] = useState<Pick<MessageSearchFilters, "from" | "mentions" | "has" | "threads">>({ from: [], mentions: [], has: [], threads: false });
    const [active, setActive] = useState(0);
    const inputRef = useRef<HTMLInputElement>(null);
    const isDm = channel.kind === "DIRECT" || channel.kind === "GROUP_DIRECT";
    const scopeLabel = isDm ? channel.label : channel.name ?? channel.label;
    const ScopeIcon = isDm ? Users : channel.kind === "PRIVATE" ? Lock : Hash;
    const hasEncrypted = channel.is_encrypted || channel.current_key_epoch > 0 || messages.some((m) => m.is_encrypted);

    // Ctrl/⌘+F searches this conversation (as in Slack); pressing it again inside the box falls back to the browser's find.
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "f" && document.activeElement !== inputRef.current) {
                e.preventDefault();
                setScoped(true);
                setOpen(true);
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);
    useEffect(() => {
        const t = setTimeout(() => setDebounced(text), 250);
        return () => clearTimeout(t);
    }, [text]);
    // Another conversation: start over.
    useEffect(() => { setOpen(false); setText(""); setDebounced(""); setScoped(true); setQuick({ from: [], mentions: [], has: [], threads: false }); }, [channel.id]);

    const filters: MessageSearchFilters = { ...EMPTY_SEARCH, ...quick, q: debounced, in: scoped ? [channel.id] : [] };
    const fullFilters: MessageSearchFilters = { ...filters, q: text };
    const searchable = isSearchable(filters);
    const server = useMessageSearch(filtersToApi(filters, 1, PREVIEW), open && searchable);
    const local = useLocalMatches(messages, filters, open && scoped && hasEncrypted);
    const results = useMemo(() => {
        const seen = new Set<string>();
        return [...local.map((m) => ({ m, local: true })), ...(server.data?.data ?? []).map((m) => ({ m, local: false }))]
            .filter(({ m }) => !seen.has(m.id) && !!seen.add(m.id))
            .slice(0, PREVIEW + local.length);
    }, [local, server.data]);
    const terms = server.data?.terms ?? highlightTerms(debounced);
    useEffect(() => setActive(0), [debounced, scoped, quick]);

    const close = () => setOpen(false);
    const showAll = () => { close(); navigate(searchUrl(fullFilters)); };
    const openResult = (m: Message) => { close(); navigate(Routes.messages.message(m.channel_id, m.id, m.parent_message_id)); };
    // Row 0 is "Show all results"; rows 1… are the previews.
    const onKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length)); }
        else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
        else if (e.key === "Enter") { e.preventDefault(); if (active > 0 && results[active - 1]) openResult(results[active - 1].m); else if (isSearchable(fullFilters)) showAll(); }
        else if (e.key === "Backspace" && !text && scoped) setScoped(false);
    };
    const toggle = <K extends keyof typeof quick>(k: K, v: (typeof quick)[K]) => setQuick((q) => ({ ...q, [k]: v }));
    const fromMe = !!myMembershipId && quick.from.includes(myMembershipId);
    const includesMe = !!myMembershipId && quick.mentions.includes(myMembershipId);

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <Tooltip>
                <PopoverAnchor asChild>
                    <TooltipTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label="Search this conversation" onClick={() => { setScoped(true); setOpen(true); }}><Search /></Button>
                    </TooltipTrigger>
                </PopoverAnchor>
                <TooltipContent>Search this conversation <kbd className="ml-1 text-[10px] opacity-70">Ctrl F</kbd></TooltipContent>
            </Tooltip>
            <PopoverContent align="end" sideOffset={6} className="w-[min(640px,calc(100vw-1rem))] p-0" onOpenAutoFocus={(e) => { e.preventDefault(); inputRef.current?.focus(); }}>
                <div className="flex items-center gap-2 border-b border-border px-3 py-2.5">
                    <Search className="size-4 shrink-0 text-muted-foreground" />
                    {scoped && (
                        <span className="inline-flex max-w-[45%] shrink-0 items-center gap-1 rounded bg-info-soft px-1.5 py-0.5 text-[13px] font-medium text-info">
                            in:<ScopeIcon className="size-3" /><span className="truncate">{scopeLabel}</span>
                            <button type="button" className="rounded hover:bg-info/15" onClick={() => { setScoped(false); inputRef.current?.focus(); }} aria-label="Search everywhere instead"><X className="size-3" /></button>
                        </span>
                    )}
                    <input
                        ref={inputRef}
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        onKeyDown={onKeyDown}
                        placeholder={scoped ? "Search" : "Search all messages"}
                        aria-label={scoped ? `Search ${scopeLabel}` : "Search all messages"}
                        className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
                    />
                    {(text || !scoped) && <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => { setText(""); setDebounced(""); setScoped(true); setQuick({ from: [], mentions: [], has: [], threads: false }); inputRef.current?.focus(); }}>Clear</Button>}
                </div>
                <div className="flex gap-1.5 overflow-x-auto border-b border-border px-3 py-2">
                    <FilterChip active={scoped} icon={ScopeIcon} onClick={() => setScoped((s) => !s)}>{isDm ? "In this conversation" : "In this channel"}</FilterChip>
                    {myMembershipId && <FilterChip active={fromMe} icon={User} onClick={() => toggle("from", fromMe ? [] : [myMembershipId])}>From me</FilterChip>}
                    {myMembershipId && <FilterChip active={includesMe} icon={AtSign} onClick={() => toggle("mentions", includesMe ? [] : [myMembershipId])}>Includes me</FilterChip>}
                    <FilterChip active={quick.has.includes("link")} icon={Link2} onClick={() => toggle("has", quick.has.includes("link") ? [] : ["link"])}>Has a link</FilterChip>
                    <FilterChip active={quick.threads} icon={MessageSquare} onClick={() => toggle("threads", !quick.threads)}>Threads only</FilterChip>
                </div>
                <div className="max-h-[min(60vh,520px)] overflow-y-auto p-2">
                    {isSearchable(fullFilters) && (
                        <button
                            type="button"
                            onClick={showAll}
                            onMouseEnter={() => setActive(0)}
                            className={cn("flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm text-foreground", active === 0 && "bg-accent")}
                        >
                            <Search className="size-4 shrink-0 text-muted-foreground" />
                            <span className="min-w-0 flex-1 truncate">
                                {scoped ? <>Show all results in {isDm ? "this conversation" : <b>#{scopeLabel}</b>}</> : "Show all results"}{text.trim() && <> for: <b>{text.trim()}</b></>}
                            </span>
                            <kbd className="inline-flex items-center gap-1 rounded border border-border px-1.5 text-[11px] text-muted-foreground"><CornerDownLeft className="size-3" /> Enter</kbd>
                        </button>
                    )}
                    {!searchable ? (
                        <p className="px-2 py-6 text-center text-xs text-muted-foreground">Type at least two characters or pick a filter.</p>
                    ) : (
                        <>
                            <div className="px-2 pb-1.5 pt-3 text-xs text-muted-foreground">
                                {debounced.trim() ? "Messages" : scoped ? <>Recent messages in {isDm ? "this conversation" : `#${scopeLabel}`}</> : "Recent messages"}
                            </div>
                            {server.isPending && !local.length ? (
                                <div className="space-y-2 px-1">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-lg" />)}</div>
                            ) : results.length === 0 ? (
                                <p className="px-2 py-4 text-center text-xs text-muted-foreground">{server.error ? "Search failed. Try again." : "No messages match."}</p>
                            ) : (
                                <div className="space-y-1.5" role="listbox" aria-label="Matching messages">
                                    {results.map(({ m, local: isLocal }, i) => (
                                        <div key={m.id} role="option" aria-selected={active === i + 1} onMouseEnter={() => setActive(i + 1)} className={cn("rounded-lg", active === i + 1 && "ring-2 ring-ring")}>
                                            <SearchResultCard message={m} terms={terms} compact local={isLocal} onOpen={close} channelLabel={scoped ? scopeLabel : undefined} />
                                        </div>
                                    ))}
                                </div>
                            )}
                            {hasEncrypted && scoped && (
                                <p className="mt-2 flex items-start gap-1.5 px-2 text-[11px] text-muted-foreground">
                                    <LockKeyhole className="mt-px size-3 shrink-0" /> Encrypted messages are searched on this device, among the ones already loaded in this conversation. Scroll up to load older ones.
                                </p>
                            )}
                        </>
                    )}
                </div>
            </PopoverContent>
        </Popover>
    );
}
