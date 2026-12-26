import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Download, FileText, PenLine } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/ui/states";
import { formatDate, formatMoney } from "@/lib/format";
import { renderMarkdown, markdownClass } from "@/lib/markdown";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { PortalAgreementStatusOptions } from "@/config/constants/dropdowns/portal/portal.options";
import { ContractPartyTypeFormOptions } from "@/config/constants/dropdowns/contracts/contract-terms.options";
import { useDownloadPortalContractPdf, usePortalContract, useSignPortalContract } from "@/features/portal/hooks/use-portal";
import { PortalCard, PortalHeader } from "../components/portal-ui";
import { PORTAL_PATHS } from "../portal-paths";

/**
 * Read a contract — /portal/agreements/contracts/:id (07 §11, 04 §24, §61). Shows the text of the version shared with
 * the customer (sent for signature, signed, or marked customer-visible) and downloads it as PDF (the signed document
 * once everyone signed). @perm portal.contracts.read · sign portal.contracts.sign
 * @api GET /portal/contracts/:id · GET /portal/contracts/:id/pdf · POST /portal/contracts/:id/sign
 */
export default function PortalContractPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const q = usePortalContract(id);
    const download = useDownloadPortalContractPdf();
    const sign = useSignPortalContract();
    if (q.isLoading) return <PageSkeleton />;
    if (q.error || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
    const c = q.data;
    const meta = [
        { label: "Number", value: c.number },
        { label: "Version", value: c.version?.label },
        { label: "Value", value: c.total_value ? formatMoney(c.total_value, c.currency ?? "EUR") : null },
        { label: "Starts", value: c.effective_date || c.start_date ? formatDate(c.effective_date ?? c.start_date) : null },
        { label: "Ends", value: c.end_date ? formatDate(c.end_date) : null },
        { label: "Renews", value: c.renewal_date ? formatDate(c.renewal_date) : null },
        { label: "Signed", value: c.signature_date ? formatDate(c.signature_date) : null },
    ].filter((m) => m.value);
    return (
        <>
            <Button variant="ghost" size="sm" asChild className="-ml-2 mb-2"><Link to={`${PORTAL_PATHS.agreements}?tab=contracts`}><ArrowLeft /> Agreements</Link></Button>
            <PortalHeader
                title={c.title}
                description={<span className="flex flex-wrap items-center gap-2">{c.type?.name ?? "Contract"}<Badge variant={c.awaiting_signature ? "warning" : c.status === "ACTIVE" || c.status === "FULLY_SIGNED" ? "success" : "neutral"}>{getDropdownOptionLabel(PortalAgreementStatusOptions, c.status)}</Badge></span>}
                actions={
                    <>
                        {c.can_download && <Button variant="outline" loading={download.isPending} onClick={() => download.mutate({ id: c.id, number: c.number })}><Download /> Download PDF</Button>}
                        {c.can_sign && <Button loading={sign.isPending} onClick={() => sign.mutate(c.id, { onSuccess: (r) => navigate(r.path) })}><PenLine /> Sign</Button>}
                    </>
                }
            />
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
                <PortalCard className="order-2 lg:order-1">
                    {c.sections.length ? (
                        <article className="space-y-5">
                            {c.sections.map((s, i) => (
                                <section key={s.key} className={s.is_appendix && !c.sections[i - 1]?.is_appendix ? "border-t border-border pt-5" : undefined}>
                                    <h2 className="mb-2 text-[15px] font-medium text-foreground">{s.title}</h2>
                                    {s.body?.trim() && <div className={markdownClass} dangerouslySetInnerHTML={{ __html: renderMarkdown(s.body) }} />}
                                </section>
                            ))}
                        </article>
                    ) : (
                        <EmptyState compact icon={FileText} title="The document is not shared yet" description="The team shares the contract text when it is ready for you." />
                    )}
                </PortalCard>
                <div className="order-1 space-y-5 lg:order-2">
                    <PortalCard title="Details">
                        <dl className="space-y-2.5">
                            {meta.map((m) => <div key={m.label}><dt className="text-xs text-muted-foreground">{m.label}</dt><dd className="text-[13px] tabular">{m.value}</dd></div>)}
                        </dl>
                    </PortalCard>
                    {c.parties.length > 0 && (
                        <PortalCard title="Parties">
                            <ul className="space-y-2.5">
                                {c.parties.map((p, i) => (
                                    <li key={i} className="text-[13px]">
                                        <div className="text-xs text-muted-foreground">{getDropdownOptionLabel(ContractPartyTypeFormOptions, p.party_type)}</div>
                                        <div className="font-medium">{p.legal_name}</div>
                                        {(p.vat_number || p.registration_number) && <div className="text-xs text-muted-foreground">{[p.vat_number && `VAT ${p.vat_number}`, p.registration_number && `Reg. no. ${p.registration_number}`].filter(Boolean).join(" · ")}</div>}
                                    </li>
                                ))}
                            </ul>
                        </PortalCard>
                    )}
                </div>
            </div>
        </>
    );
}
