import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Building2, ClipboardList, FolderKanban, Mail, Phone, Plus, ShieldCheck, Sparkles, Ticket } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Section } from "@/components/ui/page";
import { Markdown } from "@/components/ui/markdown";
import { ListInput } from "@/components/ui/list-input";
import { Can } from "@/components/access/can";
import { usePermission } from "@/hooks/use-permission";
import { formatDate, formatRelative } from "@/lib/format";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { SupportChannelTypeOptions } from "@/config/constants/dropdowns/support/support.options";
import { useSummarizeConversation, useUpdateConversation } from "@/features/support/hooks/use-support";
import type { ConversationDetail } from "@/features/support/interfaces/support.interfaces";
import { ConversationStatusBadge, SlaChip, TicketStatusBadge } from "@/components/support/support-badges";
import { ConversationTasksSection } from "./work-items";
import { Routes } from "@/routes/routes";

/** Right pane of the inbox (and a sheet on smaller screens): customer, linked tickets, history, AI summary. */
export function ConversationDetails({ conversation: c }: { conversation: ConversationDetail }) {
    const navigate = useNavigate();
    const canAi = usePermission("support.ai.use");
    const canUpdate = usePermission("support.conversations.update");
    const update = useUpdateConversation();
    const summarize = useSummarizeConversation();
    const [summary, setSummary] = useState<string | null>(c.ai_summary);
    const [unavailable, setUnavailable] = useState<string | null>(null);
    const tickets = [...c.primary_tickets, ...c.ticket_links.map((l) => ({ ...l.ticket, sla_breached: false, sla_at_risk: false, resolution_due_at: null, first_response_due_at: null, priority: "NORMAL" as const }))];

    return (
        <div className="space-y-6 p-4">
            <Section title="Customer">
                <div className="space-y-1.5 text-[13px]">
                    <div className="font-medium text-foreground">{c.customer_name || c.contact?.first_name || c.customer_email || "Unknown"}</div>
                    {c.customer_email && <div className="flex items-center gap-1.5 text-muted-foreground"><Mail className="size-3.5" /> <span className="truncate">{c.customer_email}</span></div>}
                    {c.customer_phone && <a href={`tel:${c.customer_phone.replace(/[^\d+]/g, "")}`} className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground"><Phone className="size-3.5" /> <span className="truncate">{c.customer_phone}</span></a>}
                    {c.form_submission_id && c.channel?.form_id && (
                        <Link to={`${Routes.docs.form(c.channel.form_id)}?tab=responses`} className="flex items-center gap-1.5 text-info hover:underline"><ClipboardList className="size-3.5" /> Form response</Link>
                    )}
                    {c.company && (
                        <Link to={Routes.crm.company(c.company.id)} className="flex items-center gap-1.5 text-info hover:underline"><Building2 className="size-3.5" /> {c.company.name}</Link>
                    )}
                    <div className="text-xs text-muted-foreground">
                        {getDropdownOptionLabel(SupportChannelTypeOptions, c.channel_type)}{c.inbox ? ` · ${c.inbox.name}` : ""} · started {formatDate(c.created_at)}
                    </div>
                </div>
            </Section>

            {c.channel_type === "EMAIL" && (canUpdate || c.cc_emails.length > 0) && (
                <Section title="Cc">
                    <p className="mb-2 text-xs text-muted-foreground">Copied on every reply. Filled from the customer's To and Cc.</p>
                    {canUpdate ? (
                        <ListInput
                            value={c.cc_emails}
                            onChange={(cc_emails) => update.mutate({ id: c.id, cc_emails })}
                            type="email"
                            itemLabel="email address"
                            placeholder="Add an email address"
                            normalize={(v) => v.trim().toLowerCase()}
                            validate={(v) => (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? "Enter a valid email address" : v === c.customer_email?.toLowerCase() ? "This is the customer's address" : null)}
                            max={20}
                            pasteSeparator={/[\s,;]+/}
                            emptyText="No one else is copied."
                        />
                    ) : (
                        <ul className="space-y-1 text-[13px] text-muted-foreground">{c.cc_emails.map((e) => <li key={e} className="truncate">{e}</li>)}</ul>
                    )}
                </Section>
            )}

            {c.inbox?.project && (
                <Section title="Project">
                    <div className="space-y-1.5 text-[13px]">
                        <Link to={Routes.projects.project(c.inbox.project.id)} className="flex items-center gap-1.5 text-info hover:underline">
                            <FolderKanban className="size-3.5" /> {c.inbox.project.name}{c.inbox.project.code ? ` (${c.inbox.project.code})` : ""}
                        </Link>
                        {c.inbox.project.company && (
                            <Link to={Routes.crm.company(c.inbox.project.company.id)} className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground hover:underline"><Building2 className="size-3.5" /> Client: {c.inbox.project.company.name}</Link>
                        )}
                        <p className="text-xs text-muted-foreground">From the {c.inbox.name} inbox. The AI assistant answers about this project.</p>
                    </div>
                </Section>
            )}

            {(c.external_user_id || (c.visitor_attributes && Object.keys(c.visitor_attributes).length > 0)) && (
                <Section title="From the app">
                    <div className="space-y-2 text-[13px]">
                        {c.external_user_id && (
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-muted-foreground">User id</span>
                                <code className="truncate text-foreground">{c.external_user_id}</code>
                                {c.identity_verified
                                    ? <Badge variant="success" title="Signed by the app with the channel's identity secret"><ShieldCheck className="size-3" /> Verified</Badge>
                                    : <Badge variant="warning" title="The app did not sign this identity, so it could be claimed by anyone">Unverified</Badge>}
                            </div>
                        )}
                        {c.visitor_attributes && Object.keys(c.visitor_attributes).length > 0 && (
                            <dl className="grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-3 gap-y-1">
                                {Object.entries(c.visitor_attributes).map(([k, v]) => (
                                    <div key={k} className="contents">
                                        <dt className="truncate text-muted-foreground">{k}</dt>
                                        <dd className="break-words text-foreground">{v === null ? "—" : String(v)}</dd>
                                    </div>
                                ))}
                            </dl>
                        )}
                    </div>
                </Section>
            )}

            <Section
                title="Tickets"
                actions={
                    <Can permission="support.tickets.create">
                        <Button size="sm" variant="outline" onClick={() => navigate(`${Routes.support.newTicket}?conversation=${c.id}`)}>
                            <Plus /> Ticket
                        </Button>
                    </Can>
                }
            >
                {tickets.length ? (
                    <ul className="space-y-2">
                        {tickets.map((t) => (
                            <li key={t.id}>
                                <Link to={Routes.support.ticket(t.reference)} className="block rounded-md border border-border p-2 transition-colors hover:bg-secondary/60">
                                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                        <Ticket className="size-3.5" /> {t.reference}
                                        <span className="ml-auto"><TicketStatusBadge status={t.status} /></span>
                                    </div>
                                    <div className="mt-1 truncate text-[13px] text-foreground">{t.subject}</div>
                                    {(t.sla_breached || t.sla_at_risk || t.resolution_due_at) && <div className="mt-1"><SlaChip breached={t.sla_breached} atRisk={t.sla_at_risk} due={t.first_response_due_at ?? t.resolution_due_at} /></div>}
                                </Link>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="text-xs text-muted-foreground">No ticket yet. Create one to track SLA and work.</p>
                )}
            </Section>

            <ConversationTasksSection conversationId={c.id} />

            {canAi && (
                <Section
                    title="Summary"
                    actions={
                        <Button
                            size="sm"
                            variant="ghost"
                            loading={summarize.isPending}
                            onClick={() =>
                                summarize.mutate(c.id, {
                                    onSuccess: (r) => {
                                        if (r.available) { setSummary(r.summary); setUnavailable(null); }
                                        else setUnavailable(r.reason === "ai_not_configured" ? "Connect an AI provider in Admin → Integrations to use summaries." : "The AI provider did not respond. Try again later.");
                                    },
                                })
                            }
                        >
                            <Sparkles /> {summary ? "Refresh" : "Summarize"}
                        </Button>
                    }
                >
                    {unavailable && <p role="status" className="mb-1.5 text-xs text-warning">{unavailable}</p>}
                    {summary ? <Markdown source={summary} className="space-y-1.5 text-[13px]" /> : <p className="text-xs text-muted-foreground">No summary yet.</p>}
                </Section>
            )}

            {c.csat_ratings.some((r) => r.submitted_at) && (
                <Section title="Satisfaction">
                    {c.csat_ratings.filter((r) => r.submitted_at).map((r) => (
                        <div key={r.id} className="text-[13px]">
                            <span className="font-medium tabular">{r.rating}/5</span>
                            {r.comment && <span className="text-muted-foreground"> — “{r.comment}”</span>}
                        </div>
                    ))}
                </Section>
            )}

            <Section title="Previous conversations">
                {c.customer_history.length ? (
                    <ul className="space-y-1.5">
                        {c.customer_history.map((h) => (
                            <li key={h.id}>
                                <Link to={Routes.support.conversation(h.id)} className="flex items-center gap-2 text-[13px] hover:underline">
                                    <span className="min-w-0 flex-1 truncate">{h.subject || "No subject"}</span>
                                    <ConversationStatusBadge status={h.status} />
                                </Link>
                                <div className="text-[11px] text-muted-foreground">{formatRelative(h.created_at)}</div>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="text-xs text-muted-foreground">First conversation with this customer.</p>
                )}
            </Section>
        </div>
    );
}
