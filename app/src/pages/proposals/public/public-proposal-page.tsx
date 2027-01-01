import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Clock, Download, FileText, FileX2, MailCheck, MessageSquare, PenLine, Receipt, RefreshCw, X, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { getApiErrorMessage, getApiErrorStatus } from "@/lib/api-error";
import { formatDateIn, formatMoney } from "@/lib/format";
import { fillLabel } from "@/lib/fill-label";
import { renderMarkdown, markdownClass } from "@/lib/markdown";
import { cn } from "@/lib/utils";
import { PublicPageFooter } from "@/components/public/public-page-footer";
import { SignatureField, type SignatureMethod } from "@/components/ui/signature-pad";
import {
    useCommentPublicProposal, useDecidePublicProposal, useDownloadPublicProposalPdf, usePublicProposal, useQuotePublicSelection, useSendPublicCode, useVerifyPublicCode,
} from "@/features/proposals/hooks/use-proposals";
import { useEngagementBeacon } from "@/features/proposals/hooks/use-engagement-beacon";
import { publicDecisionSchema, type PublicDecisionFormValues } from "@/features/proposals/validation-schemas/proposals.schema";
import type { ProposalCustomerDecision, ProposalPageLabels, PublicProposal, PublicTotals } from "@/features/proposals/interfaces/proposals.interfaces";

const ACCESS_KEY = (token: string) => `lq-proposal-access:${token.slice(0, 16)}`;
const readAccess = (token: string) => {
    try { return sessionStorage.getItem(ACCESS_KEY(token)); } catch { return null; }
};

/**
 * /p/:token — customer view of a SENT proposal (no login). Token = read access to the sent version only.
 * @api GET /public/proposals/:token · POST …/selection · …/decision · …/comments · …/send-code · …/verify
 * @states loading · invalid link · cancelled · expired (read only) · verification required · decided · active
 * Every text is in the proposal's language: `page_labels` (page), `labels` (document wording) and `signature_labels`
 * from the API; only the load errors (no proposal, so no language yet) stay in English.
 */
export default function PublicProposalPage() {
    const { token = "" } = useParams();
    const [access, setAccess] = useState<string | null>(() => readAccess(token));
    const q = usePublicProposal(token, access);
    usePageMetadata({ title: q.data ? `${q.data.proposal.title} · ${q.data.organization.name}` : "Proposal" });

    useEffect(() => {
        const meta = document.createElement("meta");
        meta.name = "robots";
        meta.content = "noindex, nofollow";
        document.head.appendChild(meta);
        return () => { document.head.removeChild(meta); };
    }, []);
    // The proposal's language for screen readers and hyphenation.
    const language = q.data?.proposal.language;
    useEffect(() => {
        if (!language) return;
        const before = document.documentElement.lang;
        document.documentElement.lang = language;
        return () => { document.documentElement.lang = before; };
    }, [language]);

    return (
        <div className="flex min-h-screen flex-col bg-background text-foreground">
            <header className="border-b border-border bg-card">
                <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
                    {q.data?.organization.logo_url ? (
                        <img src={q.data.organization.logo_url} alt="" className="size-8 rounded-md object-contain" />
                    ) : (
                        <span className="grid size-8 place-items-center rounded-md bg-primary text-xs font-semibold text-primary-foreground">{(q.data?.organization.name ?? "·").slice(0, 2).toUpperCase()}</span>
                    )}
                    <span className="truncate text-sm font-medium">{q.data?.organization.name ?? ""}</span>
                    {q.data && <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">{q.data.proposal.number}{q.data.version ? ` · v${q.data.version.version_number}` : ""}</span>}
                </div>
            </header>
            <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 md:py-8">
                {q.isPending ? (
                    <div className="space-y-4"><Skeleton className="h-10 w-2/3" /><Skeleton className="h-40" /><Skeleton className="h-64" /></div>
                ) : q.error ? (
                    <Notice icon={FileX2} title={getApiErrorStatus(q.error) === 404 ? "This link is not valid" : "We couldn't load this proposal"} text={getApiErrorStatus(q.error) === 404 ? "Ask the sender for a new link." : getApiErrorMessage(q.error)} />
                ) : q.data.state === "CANCELLED" ? (
                    <Notice icon={XCircle} title={q.data.page_labels.cancelled_title} text={fillLabel(q.data.page_labels.cancelled_text, { org: q.data.organization.name, title: q.data.proposal.title })} />
                ) : q.data.state === "VERIFICATION_REQUIRED" ? (
                    <VerifyStep token={token} data={q.data} onVerified={(a) => { try { sessionStorage.setItem(ACCESS_KEY(token), a); } catch { /* private mode */ } setAccess(a); }} />
                ) : (
                    <ProposalBody token={token} access={access} data={q.data} />
                )}
            </main>
            {/* On phones the fixed bottom bar covers the last ~110px: keep the footer above it. */}
            <PublicPageFooter organization={q.data?.organization} note={q.data?.page_labels.footer_note ?? "Powered by Logiqdev OS · this page is private to its recipients"} labels={q.data?.footer_labels} language={language} className={cn(q.data?.version && "pb-28 lg:pb-0")} />
        </div>
    );
}

function Notice({ icon: Icon, title, text }: { icon: typeof FileX2; title: string; text: string }) {
    return (
        <div className="mx-auto max-w-md rounded-lg border border-border bg-card p-6 text-center">
            <Icon className="mx-auto mb-3 size-8 text-muted-foreground" />
            <h1 className="text-lg font-medium">{title}</h1>
            <p className="mt-1 text-[13px] text-muted-foreground">{text}</p>
        </div>
    );
}

function VerifyStep({ token, data, onVerified }: { token: string; data: PublicProposal; onVerified: (access: string) => void }) {
    const send = useSendPublicCode();
    const verify = useVerifyPublicCode();
    const [email, setEmail] = useState("");
    const [code, setCode] = useState("");
    const [sent, setSent] = useState(false);
    const [devCode, setDevCode] = useState<string | null>(null);
    const t = data.page_labels;
    return (
        <div className="mx-auto max-w-md space-y-4 rounded-lg border border-border bg-card p-5">
            <MailCheck className="size-7 text-info" />
            <div>
                <h1 className="text-lg font-medium">{t.verify_title}</h1>
                <p className="mt-1 text-[13px] text-muted-foreground">{fillLabel(data.hint ? t.verify_text_hint : t.verify_text, { title: data.proposal.title, hint: data.hint ?? "" })}</p>
            </div>
            {!sent ? (
                <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); send.mutate({ token, email }, { onSuccess: (r) => { setSent(true); setDevCode(r.dev_code ?? null); } }); }}>
                    <div className="space-y-1.5"><Label htmlFor="v-email">{t.email}</Label><Input id="v-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
                    <Button type="submit" className="w-full" loading={send.isPending}>{t.send_code}</Button>
                </form>
            ) : (
                <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); verify.mutate({ token, code }, { onSuccess: (r) => onVerified(r.access) }); }}>
                    <p className="text-[13px] text-muted-foreground">{fillLabel(t.code_sent, { email })}</p>
                    {devCode && <p className="rounded-md bg-secondary px-2 py-1 text-xs text-muted-foreground">{t.dev_code}: <span className="font-mono text-foreground">{devCode}</span></p>}
                    <div className="space-y-1.5"><Label htmlFor="v-code">{t.code}</Label><Input id="v-code" placeholder="000000" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} required /></div>
                    <Button type="submit" className="w-full" loading={verify.isPending} disabled={code.length < 6}>{t.open_proposal}</Button>
                    <Button type="button" variant="ghost" className="w-full" onClick={() => { setSent(false); setCode(""); }}>{t.use_another_email}</Button>
                </form>
            )}
        </div>
    );
}

/** Section anchors of the page (mobile bottom navigation and "Request changes" jump here). */
const ANCHORS = { proposal: "pp-proposal", pricing: "pp-pricing", comments: "pp-comments", decision: "pp-decision" } as const;
type Anchor = keyof typeof ANCHORS;
const NAV: { key: Anchor; label: "nav_proposal" | "nav_pricing" | "nav_comments" | "nav_decision"; icon: typeof FileText }[] = [
    { key: "proposal", label: "nav_proposal", icon: FileText },
    { key: "pricing", label: "nav_pricing", icon: Receipt },
    { key: "comments", label: "nav_comments", icon: MessageSquare },
    { key: "decision", label: "nav_decision", icon: CheckCircle2 },
];
const scrollToAnchor = (key: Anchor) => document.getElementById(ANCHORS[key])?.scrollIntoView({ behavior: "smooth", block: "start" });

/** The anchor currently in view (for the mobile bottom navigation). */
function useActiveAnchor(): Anchor {
    const [active, setActive] = useState<Anchor>("proposal");
    useEffect(() => {
        const els = NAV.map((n) => document.getElementById(ANCHORS[n.key])).filter((e): e is HTMLElement => !!e);
        const obs = new IntersectionObserver(
            (entries) => {
                const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
                const key = visible && NAV.find((n) => ANCHORS[n.key] === visible.target.id)?.key;
                if (key) setActive(key);
            },
            { rootMargin: "-20% 0px -60% 0px" },
        );
        els.forEach((e) => obs.observe(e));
        return () => obs.disconnect();
    }, []);
    return active;
}

const SEEN_KEY = (token: string) => `lq-proposal-version-notice:${token.slice(0, 16)}`;

/** "A newer version was sent since your last visit" (dismissed per link and version). */
function VersionNotice({ token, current, previous, t }: { token: string; current: number; previous: number | null | undefined; t: ProposalPageLabels }) {
    const [dismissed, setDismissed] = useState(() => {
        try { return localStorage.getItem(SEEN_KEY(token)) === String(current); } catch { return false; }
    });
    if (!previous || dismissed) return null;
    const dismiss = () => {
        try { localStorage.setItem(SEEN_KEY(token), String(current)); } catch { /* private mode: hide for this visit only */ }
        setDismissed(true);
    };
    return (
        <div role="status" className="flex items-start gap-2 rounded-md bg-info-soft px-3 py-2 text-[13px] text-info">
            <RefreshCw className="mt-0.5 size-4 shrink-0" />
            <span className="flex-1">{fillLabel(t.version_updated, { current, previous })}</span>
            <button type="button" onClick={dismiss} aria-label={t.dismiss} className="rounded p-0.5 hover:bg-info/10"><X className="size-4" /></button>
        </div>
    );
}

function ProposalBody({ token, access, data }: { token: string; access: string | null; data: PublicProposal }) {
    const v = data.version!;
    const c = data.proposal.currency;
    // Document wording (`labels`) and the page's own wording (`page_labels`) both follow the proposal's language.
    const t = data.labels;
    const pt = data.page_labels;
    const lang = data.proposal.language;
    const freq = (f: string | null) => ({ monthly: t.monthly, quarterly: t.quarterly, annual: t.annual } as Record<string, string>)[f ?? "monthly"] ?? f ?? t.monthly;
    const trigger = (k: string) => ({ ON_ACCEPTANCE: t.on_acceptance, ON_MILESTONE: t.on_milestone, ON_DELIVERY: t.on_delivery, ON_SIGNATURE: t.on_signature, ON_DATE: t.on_date, RECURRING: t.recurring } as Record<string, string>)[k] ?? k;
    const active = data.state === "ACTIVE";
    const quote = useQuotePublicSelection();
    const pdf = useDownloadPublicProposalPdf();
    useEngagementBeacon(token, access, v.sections.map((s) => s.id), data.state !== "CANCELLED");
    const initialSelected = data.decision?.selected_optional_item_ids ?? v.line_items.filter((l) => l.is_optional && l.selected_by_customer).map((l) => l.id);
    const [selected, setSelected] = useState<string[]>(initialSelected);
    const [totals, setTotals] = useState<PublicTotals>(v.totals);
    useEffect(() => setTotals(v.totals), [v.totals]);
    // Accept / decline open their form in the decision card; request changes opens its form in the comments section.
    const [mode, setMode] = useState<"ACCEPTED" | "REJECTED" | null>(null);
    const [changesOpen, setChangesOpen] = useState(false);
    const [done, setDone] = useState<ProposalCustomerDecision | null>(null);
    const activeAnchor = useActiveAnchor();

    const toggle = (id: string, on: boolean) => {
        const next = on ? [...selected, id] : selected.filter((x) => x !== id);
        const previous = selected;
        setSelected(next); // optimistic: the checkbox changes at once, the totals follow; a refusal puts it back
        quote.mutate({ token, access, ids: next }, { onSuccess: (r) => setTotals(r.totals), onError: () => setSelected(previous) });
    };
    const choose = (m: "ACCEPTED" | "REJECTED") => { setMode(m); setTimeout(() => scrollToAnchor("decision"), 0); };
    const requestChanges = () => { setChangesOpen(true); setTimeout(() => scrollToAnchor("comments"), 0); };
    const decision = { token, access, data, selected, done, onDone: setDone };

    return (
        <div className="space-y-6">
            <div id={ANCHORS.proposal} className="scroll-mt-4 space-y-1">
                <h1 className="text-2xl font-medium tracking-tight">{data.proposal.title}</h1>
                <p className="text-[13px] text-muted-foreground">
                    {[data.recipient?.contact && t.prepared_for.replace("{name}", data.recipient.contact), data.recipient?.company, data.proposal.valid_until && `${t.valid_until} ${formatDateIn(data.proposal.valid_until, lang)}`].filter(Boolean).join(" · ")}
                </p>
                <p className="text-xs text-muted-foreground">{v.sent_at ? fillLabel(pt.version_sent, { version: v.version_number, date: formatDateIn(v.sent_at, lang) }) : fillLabel(pt.version, { version: v.version_number })}</p>
            </div>
            <VersionNotice token={token} current={v.version_number} previous={v.previous_viewed_version_number} t={pt} />
            {data.state === "EXPIRED" && <div className="flex items-center gap-2 rounded-md bg-warning-soft px-3 py-2 text-[13px] text-warning"><Clock className="size-4" /> {fillLabel(pt.expired_banner, { org: data.organization.name })}</div>}
            {data.decision && data.state === "DECIDED" && (
                <div className={cn("flex items-start gap-2 rounded-md px-3 py-2 text-[13px]", data.decision.decision === "ACCEPTED" ? "bg-success-soft text-success" : "bg-danger-soft text-danger")}>
                    {data.decision.decision === "ACCEPTED" ? <CheckCircle2 className="mt-0.5 size-4" /> : <XCircle className="mt-0.5 size-4" />}
                    <span>{fillLabel(data.decision.decision === "ACCEPTED" ? pt.accepted_by : pt.declined_by, { name: data.decision.signer_name, date: formatDateIn(data.decision.created_at, lang, { time: true }) })}</span>
                </div>
            )}

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
                <div className="min-w-0 space-y-6">
                    {v.sections.map((s) => (
                        <section key={s.id} id={`section-${s.id}`} className="rounded-lg border border-border bg-card p-4 md:p-5">
                            <h2 className="mb-2 text-base font-medium">{s.title}</h2>
                            {s.body?.trim() ? <div className={markdownClass} dangerouslySetInnerHTML={{ __html: renderMarkdown(s.body) }} /> : null}
                        </section>
                    ))}

                    <div id={ANCHORS.pricing} className="scroll-mt-4 space-y-6">
                        {v.line_items.length > 0 && (
                            <section className="rounded-lg border border-border bg-card">
                                <h2 className="border-b border-border px-4 py-3 text-base font-medium">{t.investment}</h2>
                                <ul className="divide-y divide-border">
                                    {v.line_items.map((l) => (
                                        <li key={l.id} className={cn("flex items-start gap-3 px-4 py-3", l.is_optional && "bg-secondary/50")}>
                                            {l.is_optional && (
                                                <Checkbox className="mt-0.5" aria-label={fillLabel(pt.include_item, { name: l.name })} checked={selected.includes(l.id)} disabled={!active || quote.isPending} onCheckedChange={(on) => toggle(l.id, on === true)} />
                                            )}
                                            <div className="min-w-0 flex-1">
                                                <div className="text-[13.5px] text-foreground">{l.is_optional && <Badge variant="outline" className="mr-1.5">{t.optional}</Badge>}{l.name}</div>
                                                {l.description && <div className="text-xs text-muted-foreground">{l.description}</div>}
                                                <div className="text-xs text-muted-foreground">
                                                    {Number(l.quantity)} {l.unit ?? "×"} · {formatMoney(l.unit_price, c, { locale: lang })}
                                                    {Number(l.discount_amount) > 0 ? ` · ${t.discount.toLowerCase()} ${formatMoney(l.discount_amount, c, { locale: lang })}` : ""}
                                                    {l.is_recurring ? ` · ${freq(l.billing_frequency)}` : ""}
                                                </div>
                                            </div>
                                            <span className="tabular text-[13.5px]">{formatMoney(l.net_amount, c, { locale: lang })}</span>
                                        </li>
                                    ))}
                                </ul>
                                {/* On phones the totals sit right under the items (the side column comes last there). */}
                                <div className="border-t border-border px-4 py-3 lg:hidden"><TotalsRows t={t} pt={pt} totals={totals} currency={c} lang={lang} /></div>
                            </section>
                        )}

                        {(v.payment_schedule.length > 0 || v.payment_terms) && (
                            <section className="rounded-lg border border-border bg-card p-4">
                                <h2 className="mb-2 text-base font-medium">{t.payment}</h2>
                                {v.payment_schedule.length > 0 && (
                                    <ul className="mb-2 divide-y divide-border">
                                        {v.payment_schedule.map((s, i) => (
                                            <li key={i} className="flex flex-wrap justify-between gap-2 py-2 text-[13px]">
                                                <span>{s.name} <span className="text-muted-foreground">· {trigger(s.trigger).toLowerCase()}{s.milestone_name ? ` (${s.milestone_name})` : ""}{s.due_date ? ` · ${formatDateIn(s.due_date, lang)}` : ""}</span></span>
                                                <span className="tabular">{s.percentage !== null ? `${Number(s.percentage)}%` : formatMoney(s.amount, c, { locale: lang })}</span>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                {v.payment_terms && <p className="whitespace-pre-wrap text-[13px] text-muted-foreground">{v.payment_terms}</p>}
                            </section>
                        )}
                    </div>

                    <div id={ANCHORS.comments} className="scroll-mt-4 space-y-4">
                        <Comments token={token} access={access} data={data} />
                        {active && <ChangeRequest {...decision} open={changesOpen} onOpenChange={setChangesOpen} />}
                    </div>
                </div>

                <aside id={ANCHORS.decision} className="scroll-mt-4 space-y-4 lg:sticky lg:top-4 lg:h-fit">
                    <div className="hidden rounded-lg border border-border bg-card p-4 lg:block"><TotalsRows t={t} pt={pt} totals={totals} currency={c} lang={lang} /></div>
                    <Button variant="outline" className="w-full" loading={pdf.isPending} onClick={() => pdf.mutate({ token, access })}>
                        <Download /> {pt.download_pdf}
                    </Button>
                    {(active || done) && <DecisionCard {...decision} mode={mode} onModeChange={setMode} onRequestChanges={requestChanges} />}
                </aside>
            </div>

            <MobileBar
                total={formatMoney(totals.gross_total, c, { locale: lang })}
                totalLabel={t.total}
                t={pt}
                active={active && !done}
                activeAnchor={activeAnchor}
                onAccept={() => choose("ACCEPTED")}
                onDecline={() => choose("REJECTED")}
                onRequestChanges={requestChanges}
            />
        </div>
    );
}

function TotalsRows({ t, pt, totals, currency: c, lang }: { t: PublicProposal["labels"]; pt: ProposalPageLabels; totals: PublicTotals; currency: string; lang: string }) {
    return (
        <>
            <Row label={t.subtotal} value={formatMoney(totals.net_total, c, { locale: lang })} />
            {totals.tax_total > 0 && <Row label={t.tax} value={formatMoney(totals.tax_total, c, { locale: lang })} />}
            <div className="my-2 border-t border-border" />
            <Row label={t.total} value={formatMoney(totals.gross_total, c, { locale: lang })} strong />
            {totals.recurring_monthly > 0 && <Row label={t.recurring} value={`${formatMoney(totals.recurring_monthly, c, { locale: lang })} ${t.per_month}`} />}
            {totals.optional_total > 0 && <Row label={pt.optional_not_selected} value={formatMoney(totals.optional_total, c, { locale: lang })} />}
        </>
    );
}

/**
 * Phones only: a bar fixed to the bottom with the total and the decision actions, and a section menu
 * (Proposal · Pricing · Comments · Decision) so the price and the decision are never a long scroll away.
 */
function MobileBar({ total, totalLabel, t, active, activeAnchor, onAccept, onDecline, onRequestChanges }: {
    total: string; totalLabel: string; t: ProposalPageLabels; active: boolean; activeAnchor: Anchor; onAccept: () => void; onDecline: () => void; onRequestChanges: () => void;
}) {
    return (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] shadow-lg backdrop-blur lg:hidden">
            <div className="flex items-center gap-2 px-3 py-2">
                <button type="button" onClick={() => scrollToAnchor("pricing")} className="mr-auto shrink-0 text-left" aria-label={`${totalLabel} ${total}, ${t.show_pricing}`}>
                    <div className="text-[11px] text-muted-foreground">{totalLabel}</div>
                    <div className="whitespace-nowrap text-base font-semibold tabular">{total}</div>
                </button>
                {active && (
                    <>
                        <Button size="sm" variant="ghost" className="px-2" onClick={onDecline}>{t.decline}</Button>
                        <Button size="sm" variant="outline" className="px-2" onClick={onRequestChanges}>{t.bar_changes}</Button>
                        <Button size="sm" className="px-2.5" onClick={onAccept}><CheckCircle2 /> {t.bar_accept}</Button>
                    </>
                )}
            </div>
            <nav aria-label={t.nav_label} className="grid grid-cols-4 border-t border-border">
                {NAV.map((n) => (
                    <button key={n.key} type="button" onClick={() => scrollToAnchor(n.key)} aria-current={activeAnchor === n.key ? "true" : undefined}
                        className={cn("flex flex-col items-center gap-0.5 py-1.5 text-[11px] text-muted-foreground", activeAnchor === n.key && "text-primary")}>
                        <n.icon className="size-4" />{t[n.label]}
                    </button>
                ))}
            </nav>
        </div>
    );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
    return (
        <div className="flex items-center justify-between gap-2 py-0.5 text-[13px]">
            <span className="text-muted-foreground">{label}</span>
            <span className={cn("tabular", strong && "text-base font-medium")}>{value}</span>
        </div>
    );
}

interface DecisionProps { token: string; access: string | null; data: PublicProposal; selected: string[]; done: ProposalCustomerDecision | null; onDone: (d: ProposalCustomerDecision) => void }

function DecisionDone({ done, data }: { done: ProposalCustomerDecision; data: PublicProposal }) {
    const t = data.page_labels;
    return (
        <div className="rounded-lg border border-border bg-card p-4 text-center">
            <CheckCircle2 className="mx-auto mb-2 size-7 text-success" />
            <p className="text-sm font-medium">{done === "ACCEPTED" ? t.done_accepted : done === "REJECTED" ? t.done_declined : t.done_changes}</p>
            <p className="mt-1 text-xs text-muted-foreground">{fillLabel(t.done_notified, { org: data.organization.name })}</p>
        </div>
    );
}

/** Accept / decline in the side column; "Request changes" jumps to its form next to the comments. */
function DecisionCard({ mode, onModeChange, onRequestChanges, ...props }: DecisionProps & { mode: "ACCEPTED" | "REJECTED" | null; onModeChange: (m: "ACCEPTED" | "REJECTED" | null) => void; onRequestChanges: () => void }) {
    if (props.done) return <DecisionDone done={props.done} data={props.data} />;
    const t = props.data.page_labels;
    return (
        <div className="rounded-lg border border-border bg-card p-4">
            <h2 className="mb-3 text-sm font-medium">{t.your_decision}</h2>
            {!mode ? (
                <div className="space-y-2">
                    <Button className="w-full" onClick={() => onModeChange("ACCEPTED")}><CheckCircle2 /> {t.accept_proposal}</Button>
                    <div className="grid grid-cols-2 gap-2">
                        <Button variant="outline" className="h-auto min-h-9 whitespace-normal" onClick={onRequestChanges}>{t.request_changes}</Button>
                        <Button variant="outline" className="h-auto min-h-9 whitespace-normal" onClick={() => onModeChange("REJECTED")}>{t.decline}</Button>
                    </div>
                </div>
            ) : (
                <DecisionForm {...props} mode={mode} onBack={() => onModeChange(null)} />
            )}
        </div>
    );
}

/** The "Request changes" form, in the comments section. */
function ChangeRequest({ open, onOpenChange, ...props }: DecisionProps & { open: boolean; onOpenChange: (o: boolean) => void }) {
    if (props.done) return props.done === "CHANGES_REQUESTED" ? <DecisionDone done={props.done} data={props.data} /> : null;
    const t = props.data.page_labels;
    return (
        <section className="rounded-lg border border-border bg-card p-4">
            <h2 className="mb-1 flex items-center gap-2 text-base font-medium"><PenLine className="size-4" /> {t.request_changes}</h2>
            {!open ? (
                <>
                    <p className="mb-3 text-[13px] text-muted-foreground">{fillLabel(t.changes_text, { org: props.data.organization.name })}</p>
                    <Button variant="outline" onClick={() => onOpenChange(true)}>{t.request_changes}</Button>
                </>
            ) : (
                <div className="pt-2"><DecisionForm {...props} mode="CHANGES_REQUESTED" onBack={() => onOpenChange(false)} /></div>
            )}
        </section>
    );
}

function DecisionForm({ token, access, data, selected, mode, onDone, onBack }: DecisionProps & { mode: ProposalCustomerDecision; onBack: () => void }) {
    const decide = useDecidePublicProposal();
    const t = data.page_labels;
    // Acceptance signature: drawn on the shared pad, or the typed full name.
    const [signMethod, setSignMethod] = useState<SignatureMethod>("DRAWN");
    const [drawn, setDrawn] = useState<string | null>(null);
    const [signatureError, setSignatureError] = useState(false);
    const form = useForm<PublicDecisionFormValues>({
        resolver: zodResolver(publicDecisionSchema(t)),
        defaultValues: { signer_name: data.recipient?.contact ?? "", signer_email: data.recipient?.email ?? "", signer_title: "", terms_accepted: false, feedback: "" },
    });

    const submit = form.handleSubmit((values) => {
        if (mode === "ACCEPTED" && !values.terms_accepted) {
            form.setError("terms_accepted", { message: t.error_terms });
            return;
        }
        if (mode === "ACCEPTED" && signMethod === "DRAWN" && !drawn) {
            setSignatureError(true);
            return;
        }
        if (mode !== "ACCEPTED" && !values.feedback?.trim()) {
            form.setError("feedback", { message: mode === "REJECTED" ? t.error_reason : t.error_changes });
            return;
        }
        decide.mutate(
            { token, access, decision: mode, signer_name: values.signer_name, signer_email: values.signer_email, signer_title: values.signer_title || undefined, terms_accepted: values.terms_accepted, feedback: values.feedback || undefined, selected_optional_item_ids: selected, ...(mode === "ACCEPTED" && { signature_type: signMethod, signature_data_url: signMethod === "DRAWN" ? drawn ?? undefined : undefined }) },
            { onSuccess: () => onDone(mode) }
        );
    });

    return (
        <Form {...form}>
            <form onSubmit={submit} className="space-y-3">
                <FormField control={form.control} name="signer_name" render={({ field }) => (<FormItem><FormLabel>{t.full_name}</FormLabel><FormControl><Input autoComplete="name" placeholder={t.full_name} {...field} /></FormControl><FormMessage /></FormItem>)} />
                <FormField control={form.control} name="signer_email" render={({ field }) => (<FormItem><FormLabel>{t.email}</FormLabel><FormControl><Input type="email" autoComplete="email" {...field} /></FormControl><FormMessage /></FormItem>)} />
                {mode === "ACCEPTED" ? (
                    <>
                        <FormField control={form.control} name="signer_title" render={({ field }) => (<FormItem><FormLabel>{t.job_title}</FormLabel><FormControl><Input autoComplete="organization-title" placeholder="" {...field} /></FormControl></FormItem>)} />
                        <div className="space-y-1.5">
                            <SignatureField method={signMethod} onMethodChange={setSignMethod} typedName={form.watch("signer_name")} onDrawnChange={(d) => { setDrawn(d); if (d) setSignatureError(false); }} labels={data.signature_labels} nameInput={false} />
                            {signatureError && <p role="alert" className="text-[13px] text-danger">{data.signature_labels.pad_label}</p>}
                        </div>
                        <FormField control={form.control} name="terms_accepted" render={({ field }) => (
                            <FormItem>
                                <label className="flex items-start gap-2 text-[13px]">
                                    <FormControl><Checkbox className="mt-0.5" checked={field.value} onCheckedChange={(c) => field.onChange(c === true)} /></FormControl>
                                    {t.accept_terms}
                                </label>
                                <FormMessage />
                            </FormItem>
                        )} />
                    </>
                ) : (
                    <FormField control={form.control} name="feedback" render={({ field }) => (<FormItem><FormLabel>{mode === "REJECTED" ? t.reason : t.what_should_change}</FormLabel><FormControl><Textarea rows={4} placeholder="" {...field} /></FormControl><FormMessage /></FormItem>)} />
                )}
                <Button type="submit" className="w-full" variant={mode === "REJECTED" ? "destructive" : "default"} loading={decide.isPending}>
                    {mode === "ACCEPTED" ? t.accept_and_sign : mode === "REJECTED" ? t.decline_proposal : t.send_change_request}
                </Button>
                <Button type="button" variant="ghost" className="w-full" onClick={onBack} disabled={decide.isPending}>{t.back}</Button>
            </form>
        </Form>
    );
}

function Comments({ token, access, data }: { token: string; access: string | null; data: PublicProposal }) {
    const post = useCommentPublicProposal();
    const [body, setBody] = useState("");
    const [name, setName] = useState(data.recipient?.contact ?? "");
    const comments = data.comments ?? [];
    const t = data.page_labels;
    if (data.state !== "ACTIVE" && !comments.length) return null;
    return (
        <section className="rounded-lg border border-border bg-card p-4">
            <h2 className="mb-2 flex items-center gap-2 text-base font-medium"><MessageSquare className="size-4" /> {t.comments_title}</h2>
            {comments.length > 0 && (
                <ul className="mb-3 space-y-2">
                    {comments.map((cm) => (
                        <li key={cm.id} className={cn("rounded-md px-3 py-2 text-[13px]", cm.from === "agency" ? "bg-info-soft" : "bg-secondary")}>
                            <div className="mb-0.5 text-xs text-muted-foreground">{cm.from === "agency" ? data.organization.name : cm.author_name || t.you} · {formatDateIn(cm.created_at, data.proposal.language, { time: true })}</div>
                            <p className="whitespace-pre-wrap">{cm.body}</p>
                        </li>
                    ))}
                </ul>
            )}
            {data.state === "ACTIVE" && (
                <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); post.mutate({ token, access, body, author_name: name }, { onSuccess: () => setBody("") }); /* the comment appears in the thread */ }}>
                    <Textarea aria-label={t.your_question} rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t.question_placeholder} />
                    <div className="flex flex-col gap-2 sm:flex-row">
                        <Input aria-label={t.your_name} value={name} onChange={(e) => setName(e.target.value)} placeholder={t.your_name} />
                        <Button type="submit" loading={post.isPending} disabled={!body.trim() || name.trim().length < 2}>{t.send}</Button>
                    </div>
                </form>
            )}
        </section>
    );
}
