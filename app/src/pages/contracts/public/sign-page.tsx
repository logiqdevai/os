import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { isAxiosError } from "axios";
import { CheckCircle2, Clock, Download, FileX2, MailCheck, PenLine, ShieldCheck, Smartphone, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SignatureField, type SignatureMethod } from "@/components/ui/signature-pad";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { getApiErrorMessage, getApiErrorStatus } from "@/lib/api-error";
import { fillLabel } from "@/lib/fill-label";
import { formatDateIn } from "@/lib/format";
import { renderMarkdown, markdownClass } from "@/lib/markdown";
import { cn } from "@/lib/utils";
import { PublicPageFooter } from "@/components/public/public-page-footer";
import { useDeclineSigning, useDownloadPublicCertificatePdf, useDownloadPublicSignedPdf, usePublicCertificate, useSendSigningCode, useSignDocument, useSigningState, useVerifySigningCode } from "@/features/contracts/hooks/use-contracts";
import type { PublicSigningState, SigningLabelKey, SigningLabels } from "@/features/contracts/interfaces/contracts.interfaces";
import { CertificateBody } from "../pages/detail/components/signatures-tab";

/** API error in the page's language when its code is known (e.g. `verification_invalid`), else the API's message. */
function errorText(error: unknown, t: SigningLabels): string | null {
    if (!error) return null;
    const code = isAxiosError(error) ? (error.response?.data as { code?: string } | undefined)?.code : undefined;
    const key = `error_${code}` as SigningLabelKey;
    return code && key in t ? t[key] : getApiErrorMessage(error);
}

function ErrorLine({ error, t }: { error: unknown; t: SigningLabels }) {
    const text = errorText(error, t);
    return text ? <p role="alert" className="text-[13px] text-danger">{text}</p> : null;
}

/**
 * /sign/:token — in-house e-signature: 1 verify identity (one-time code) → 2 review the locked document and sign (drawn or
 * typed) → 3 done. Every text is in the contract's language (`labels` from the API, `signing-labels.ts`).
 * @api GET /public/sign/:token · POST …/send-code · …/verify · …/sign · …/decline · GET …/certificate
 */
export default function SignPage() {
    const { token = "" } = useParams();
    const q = useSigningState(token);
    const s = q.data;
    usePageMetadata({ title: s ? `${s.labels.page_title} · ${s.contract.title}` : "Sign document" });
    useEffect(() => {
        const meta = document.createElement("meta");
        meta.name = "robots";
        meta.content = "noindex, nofollow";
        document.head.appendChild(meta);
        return () => { document.head.removeChild(meta); };
    }, []);
    // The document's language for screen readers and hyphenation.
    useEffect(() => {
        if (!s?.language) return;
        const before = document.documentElement.lang;
        document.documentElement.lang = s.language;
        return () => { document.documentElement.lang = before; };
    }, [s?.language]);
    return (
        <div className="flex min-h-screen flex-col bg-background text-foreground">
            <header className="border-b border-border bg-card">
                <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
                    {s?.organization.logo_url ? <img src={s.organization.logo_url} alt="" className="size-8 rounded-md object-contain" /> : <span className="grid size-8 place-items-center rounded-md bg-primary text-xs font-semibold text-primary-foreground">{(s?.organization.name ?? "·").slice(0, 2).toUpperCase()}</span>}
                    <span className="truncate text-sm font-medium">{s?.organization.name ?? ""}</span>
                    {s && <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">{s.contract.number} · {s.version.label}</span>}
                </div>
            </header>
            <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 md:py-8">
                {q.isPending ? (
                    <div className="space-y-3"><Skeleton className="h-8 w-2/3" /><Skeleton className="h-64" /></div>
                ) : q.error || !s ? (
                    // No contract loaded, so no contract language yet: English.
                    <Notice icon={FileX2} title={getApiErrorStatus(q.error) === 404 ? "This signing link is not valid" : "We couldn't load this document"} text={getApiErrorStatus(q.error) === 404 ? "It may have been replaced by a newer link. Ask the sender to send it again." : getApiErrorMessage(q.error)} />
                ) : (
                    <Flow token={token} s={s} />
                )}
            </main>
            <PublicPageFooter organization={s?.organization} note={s?.labels.secured_note ?? "Secured signing by Logiqdev OS · every step is recorded in the audit trail"} labels={s?.footer_labels} language={s?.language} />
        </div>
    );
}

function Notice({ icon: Icon, title, text, children }: { icon: typeof FileX2; title: string; text: string; children?: React.ReactNode }) {
    return (
        <div className="mx-auto max-w-md rounded-lg border border-border bg-card p-6 text-center">
            <Icon className="mx-auto mb-3 size-8 text-muted-foreground" />
            <h1 className="text-lg font-medium">{title}</h1>
            <p className="mt-1 text-[13px] text-muted-foreground">{text}</p>
            {children}
        </div>
    );
}

function Steps({ step, t }: { step: 1 | 2 | 3; t: SigningLabels }) {
    const items = [t.step_verify, t.step_review, t.step_done];
    return (
        <ol className="mb-5 flex flex-wrap items-center gap-2 text-[12.5px]">
            {items.map((label, i) => (
                <li key={label} className="flex items-center gap-2">
                    <span className={cn("grid size-6 place-items-center rounded-full border text-xs", i + 1 < step ? "border-success bg-success-soft text-success" : i + 1 === step ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground")}>{i + 1 < step ? "✓" : i + 1}</span>
                    <span className={i + 1 === step ? "font-medium text-foreground" : "text-muted-foreground"}>{label}</span>
                    {i < items.length - 1 && <span className="h-px w-4 bg-border sm:w-8" />}
                </li>
            ))}
        </ol>
    );
}

function Flow({ token, s }: { token: string; s: PublicSigningState }) {
    const t = s.labels;
    const org = s.organization.name;
    const [showCert, setShowCert] = useState(false);
    if (s.state === "CANCELLED") return <Notice icon={XCircle} title={t.cancelled_title} text={fillLabel(t.cancelled_text, { org })} />;
    if (s.state === "EXPIRED") return <Notice icon={Clock} title={t.expired_title} text={fillLabel(t.expired_text, { org })} />;
    if (s.state === "DECLINED") return <Notice icon={XCircle} title={t.declined_title} text={t.declined_text} />;
    if (s.state === "WAITING") return <Notice icon={Clock} title={t.waiting_title} text={t.waiting_text} />;
    if (s.state === "SIGNED" || s.state === "COMPLETED") {
        return (
            <div className="space-y-4">
                <Steps step={3} t={t} />
                <Notice icon={CheckCircle2} title={s.state === "COMPLETED" ? t.completed_title : t.signed_title} text={s.state === "COMPLETED" ? t.completed_text : fillLabel(t.signed_text, { date: formatDateIn(s.signer.signed_at, s.language, { time: true }) })}>
                    {s.state === "COMPLETED" && (
                        <div className="mt-4 flex flex-wrap justify-center gap-2">
                            <Button variant="outline" onClick={() => setShowCert((v) => !v)}><ShieldCheck /> {showCert ? t.hide_certificate : t.view_certificate}</Button>
                            <SignedDownloads token={token} t={t} />
                        </div>
                    )}
                </Notice>
                {showCert && <Certificate token={token} />}
                <SignerList s={s} />
            </div>
        );
    }
    if (!s.signer.identity_verified || !s.sections) return <><Steps step={1} t={t} /><Verify token={token} s={s} /></>;
    return <><Steps step={2} t={t} /><Review token={token} s={s} /></>;
}

function SignedDownloads({ token, t }: { token: string; t: SigningLabels }) {
    const signed = useDownloadPublicSignedPdf();
    const cert = useDownloadPublicCertificatePdf();
    return (
        <>
            <Button variant="outline" loading={signed.isPending} onClick={() => signed.mutate(token)}><Download /> {t.signed_pdf}</Button>
            <Button variant="outline" loading={cert.isPending} onClick={() => cert.mutate(token)}><Download /> {t.certificate_pdf}</Button>
        </>
    );
}

/** The completion certificate is evidence and stays in English (like its PDF). */
function Certificate({ token }: { token: string }) {
    const q = usePublicCertificate(token, true);
    if (q.isPending) return <Skeleton className="h-48" />;
    if (q.error || !q.data) return <p className="text-center text-[13px] text-muted-foreground">{getApiErrorMessage(q.error)}</p>;
    return <div className="rounded-lg border border-border bg-card p-4"><CertificateBody certificate={q.data} /></div>;
}

function SignerList({ s }: { s: PublicSigningState }) {
    const t = s.labels;
    return (
        <div className="mx-auto w-full max-w-md rounded-lg border border-border bg-card p-3">
            <div className="mb-2 text-xs font-medium text-muted-foreground">{t.signers}</div>
            <ul className="space-y-1.5">
                {s.signers.map((x, i) => (
                    <li key={i} className="flex items-center gap-2 text-[13px]">
                        <span className="w-4 text-xs text-muted-foreground">{x.order}</span>
                        <span className="min-w-0 flex-1 truncate">{x.name}{x.is_you ? ` (${t.you})` : ""}</span>
                        <Badge variant={x.status === "SIGNED" ? "success" : x.status === "DECLINED" ? "danger" : "neutral"}>{x.status === "SIGNED" ? t.status_signed : x.status === "DECLINED" ? t.status_declined : t.status_pending}</Badge>
                    </li>
                ))}
            </ul>
        </div>
    );
}

function Verify({ token, s }: { token: string; s: PublicSigningState }) {
    const t = s.labels;
    const send = useSendSigningCode();
    const verify = useVerifySigningCode();
    const [sent, setSent] = useState<{ channel: "EMAIL" | "SMS"; recipient: string } | null>(null);
    const [code, setCode] = useState("");
    // Shown inline under the code field instead of toasts.
    const [notice, setNotice] = useState<string | null>(null);
    const [devCode, setDevCode] = useState<string | null>(null);
    const request = (channel: "EMAIL" | "SMS", again = false) => {
        verify.reset();
        send.mutate({ token, channel }, {
            onSuccess: (r) => {
                setSent({ channel: r.channel, recipient: r.recipient });
                setNotice(r.fallback && channel === "SMS" ? t.sms_fallback : again ? t.new_code_sent : null);
                setDevCode(r.dev_code ?? null);
            },
        });
    };
    const target = s.signer.sms_available && s.signer.phone_masked ? fillLabel(t.target_sms, { phone: s.signer.phone_masked }) : fillLabel(t.target_email, { email: s.signer.email_masked });
    return (
        <div className="mx-auto max-w-md space-y-4 rounded-lg border border-border bg-card p-5">
            {s.signer.sms_available ? <Smartphone className="size-7 text-info" /> : <MailCheck className="size-7 text-info" />}
            <div>
                <h1 className="text-lg font-medium">{s.contract.title}</h1>
                <p className="mt-1 text-[13px] text-muted-foreground">{fillLabel(t.verify_intro, { name: s.signer.name, org: s.organization.name, target })}</p>
            </div>
            {s.message && <p className="whitespace-pre-wrap rounded-md bg-secondary px-3 py-2 text-[13px]">{s.message}</p>}
            {!sent ? (
                <div className="space-y-2">
                    {s.signer.sms_available ? (
                        <>
                            <Button className="w-full" loading={send.isPending && send.variables?.channel === "SMS"} disabled={send.isPending} onClick={() => request("SMS")}><Smartphone /> {t.text_me_code}</Button>
                            <Button className="w-full" variant="ghost" loading={send.isPending && send.variables?.channel === "EMAIL"} disabled={send.isPending} onClick={() => request("EMAIL")}>{t.email_code_instead}</Button>
                        </>
                    ) : (
                        <Button className="w-full" loading={send.isPending} onClick={() => request("EMAIL")}>{t.email_me_code}</Button>
                    )}
                    <ErrorLine error={send.error} t={t} />
                </div>
            ) : (
                <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); verify.mutate({ token, code }); }}>
                    <p className="text-[13px] text-muted-foreground">{fillLabel(sent.channel === "SMS" ? t.code_sent_sms : t.code_sent_email, { recipient: sent.recipient })}</p>
                    {notice && <p role="status" className="text-[13px] text-foreground">{notice}</p>}
                    {devCode && <p className="rounded-md bg-secondary px-2 py-1 text-xs text-muted-foreground">{t.dev_code}: <span className="font-mono text-foreground">{devCode}</span></p>}
                    <div className="space-y-1.5"><Label htmlFor="sign-code">{t.code_label}</Label><Input id="sign-code" placeholder="000000" className="text-center font-mono tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} /></div>
                    <ErrorLine error={verify.error ?? send.error} t={t} />
                    <Button type="submit" className="w-full" loading={verify.isPending} disabled={code.length < 6}>{t.verify}</Button>
                    <Button type="button" variant="ghost" className="w-full" disabled={send.isPending} onClick={() => request(sent.channel, true)}>{t.send_new_code}</Button>
                    {sent.channel === "SMS" && <Button type="button" variant="ghost" className="w-full" disabled={send.isPending} onClick={() => request("EMAIL", true)}>{t.code_by_email}</Button>}
                </form>
            )}
        </div>
    );
}

function Review({ token, s }: { token: string; s: PublicSigningState }) {
    const t = s.labels;
    const sign = useSignDocument();
    const decline = useDeclineSigning();
    const [method, setMethod] = useState<SignatureMethod>("DRAWN");
    const [typed, setTyped] = useState(s.signer.name);
    const [drawn, setDrawn] = useState<string | null>(null);
    const [consent, setConsent] = useState(false);
    const [declineOpen, setDeclineOpen] = useState(false);
    const [reason, setReason] = useState("");
    const ready = consent && (method === "TYPED" ? typed.trim().length >= 2 : !!drawn);

    return (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
            <article className="min-w-0 space-y-5 rounded-lg border border-border bg-card p-4 md:p-6">
                <header className="border-b border-border pb-3">
                    <h1 className="text-xl font-medium">{s.contract.title}</h1>
                    <p className="text-xs text-muted-foreground">{s.parties.map((p) => p.legal_name).join(" · ")}</p>
                    {s.version.content_hash && <p className="mt-1 break-all font-mono text-[10.5px] text-muted-foreground">{t.fingerprint} {s.version.content_hash}</p>}
                </header>
                {(s.sections ?? []).map((sec, i) => (
                    <section key={sec.key} className="space-y-1.5">
                        <h2 className="text-[15px] font-medium">{sec.is_appendix ? `${t.appendix} · ` : `${i + 1}. `}{sec.title}</h2>
                        {sec.body?.trim() && <div className={markdownClass} dangerouslySetInnerHTML={{ __html: renderMarkdown(sec.body) }} />}
                    </section>
                ))}
            </article>
            <aside className="space-y-4 lg:sticky lg:top-4 lg:h-fit">
                <div className="space-y-3 rounded-lg border border-border bg-card p-4">
                    <h2 className="flex items-center gap-2 text-sm font-medium"><PenLine className="size-4" /> {t.your_signature}</h2>
                    <SignatureField method={method} onMethodChange={setMethod} typedName={typed} onTypedNameChange={setTyped} onDrawnChange={setDrawn} labels={t} />
                    <label className="flex items-start gap-2 text-[12.5px] leading-snug">
                        <Checkbox className="mt-0.5" checked={consent} onCheckedChange={(c) => setConsent(c === true)} />
                        <span className="whitespace-pre-wrap text-muted-foreground">{s.consent_text.body}</span>
                    </label>
                    <ErrorLine error={sign.error} t={t} />
                    <Button className="w-full" disabled={!ready} loading={sign.isPending} onClick={() => sign.mutate(
                        { token, signature_type: method, typed_name: method === "TYPED" ? typed.trim() : undefined, signature_data_url: method === "DRAWN" ? drawn ?? undefined : undefined, consent_accepted: consent, consent_text_id: s.consent_text.id },
                    )}>{t.sign_document}</Button>
                    <Button variant="ghost" className="w-full" onClick={() => setDeclineOpen(true)}>{t.decline_to_sign}</Button>
                </div>
                <SignerList s={s} />
            </aside>
            <Dialog open={declineOpen} onOpenChange={(o) => !decline.isPending && setDeclineOpen(o)}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader><DialogTitle>{t.decline_title}</DialogTitle><DialogDescription>{fillLabel(t.decline_text, { org: s.organization.name })}</DialogDescription></DialogHeader>
                    <div className="space-y-1.5">
                        <Label htmlFor="decline-reason">{t.decline_reason}</Label>
                        <Textarea id="decline-reason" rows={4} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t.decline_placeholder} />
                    </div>
                    <ErrorLine error={decline.error} t={t} />
                    <DialogFooter>
                        <Button variant="ghost" onClick={() => setDeclineOpen(false)}>{t.back}</Button>
                        <Button variant="destructive" loading={decline.isPending} disabled={reason.trim().length < 3} onClick={() => decline.mutate({ token, reason: reason.trim() }, { onSuccess: () => setDeclineOpen(false) })}>{t.decline}</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
