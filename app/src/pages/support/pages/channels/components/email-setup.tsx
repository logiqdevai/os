import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, KeyRound, Mail, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatDateTime } from "@/lib/format";
import { useEmailChannelSetup, useSetEmailInboundSecret } from "@/features/support/hooks/use-support";
import type { EmailChannelSetup, SupportChannel } from "@/features/support/interfaces/support.interfaces";
import { CopyButton } from "@/components/ui/copy-button";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { EmailProviderOptions } from "@/config/constants/dropdowns/support/support.options";
import { Routes } from "@/routes/routes";

function CodeLine({ value, label }: { value: string; label: string }) {
    return (
        <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded border border-border bg-background px-2 py-1 text-xs text-foreground">{value}</code>
            <CopyButton size="icon-sm" variant="ghost" iconOnly text={value} aria-label={`Copy ${label}`} />
        </div>
    );
}

function Steps({ children }: { children: ReactNode }) {
    return <ol className="list-decimal space-y-1.5 pl-5 text-[13px] text-muted-foreground marker:text-muted-foreground [&_strong]:text-foreground">{children}</ol>;
}

/**
 * Email in/out of an EMAIL channel (13 §1, §10): replies go out through the organization's email connection (Resend, SendGrid or
 * SMTP; 11, BYOK). Mail comes in through a Resend inbound webhook (signed), SendGrid Inbound Parse (secret in the URL) or any
 * forwarder that signs with the channel secret, and threads into conversations. The guide explains where the mail arrives:
 * forward from an existing mailbox, a subdomain whose MX points at the provider, or the provider's own receiving address.
 * @perm VIEW support.inboxes.read · secret support.inboxes.manage
 * @api GET /support/channels/:id/email-setup · POST /support/channels/:id/email-secret · @mcp support_channels_email_setup
 */
export function EmailSetup({ channel, canManage }: { channel: SupportChannel; canManage: boolean }) {
    const setup = useEmailChannelSetup(channel.id);
    const [open, setOpen] = useState(false);
    if (setup.isLoading) return <Skeleton className="h-20 w-full rounded-md" />;
    if (setup.error || !setup.data) return <p className="text-xs text-destructive">{getApiErrorMessage(setup.error) || "Could not load the email setup."}</p>;
    const s = setup.data;
    const address = s.email_address ?? "support@yourcompany.com";
    const domain = address.split("@")[1] ?? "yourcompany.com";
    return (
        <div className="space-y-5">
            <div className="space-y-3 rounded-md border border-border bg-secondary/40 p-3 text-[13px]">
                <div className="flex items-start gap-2">
                    <Mail className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                        <div className="font-medium text-foreground">Sending replies</div>
                        {s.outbound.connected ? (
                            <p className="flex items-center gap-1 text-muted-foreground"><CheckCircle2 className="size-3.5 text-success" /> Through {s.outbound.connection_name}{s.outbound.connection_name.toLowerCase().includes(getDropdownOptionLabel(EmailProviderOptions, s.outbound.provider).toLowerCase()) ? "" : ` (${getDropdownOptionLabel(EmailProviderOptions, s.outbound.provider)})`}, from {s.email_address}</p>
                        ) : (
                            <p className="flex items-center gap-1 text-warning"><TriangleAlert className="size-3.5" /> {s.outbound.reason}</p>
                        )}
                    </div>
                </div>
                <div className="flex items-start gap-2">
                    <KeyRound className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="font-medium text-foreground">Receiving email</div>
                        <p className="text-xs text-muted-foreground">
                            {s.has_inbound_secret ? `Secret set${s.inbound_secret_set_at ? ` ${formatDateTime(s.inbound_secret_set_at)}` : ""}.` : "No secret yet — inbound email is rejected until you set one (step 2 below)."}
                            {s.last_inbound_at ? ` Last email received ${formatDateTime(s.last_inbound_at)}.` : " No email received yet."}
                        </p>
                        {canManage && <Button size="sm" variant="outline" onClick={() => setOpen(true)}>{s.has_inbound_secret ? "Change secret" : "Set secret"}</Button>}
                    </div>
                </div>
            </div>

            <ReceivingGuide setup={s} address={address} domain={domain} />
            <SendingGuide setup={s} domain={domain} />
            <SecretDialog channelId={channel.id} open={open} onOpenChange={setOpen} />
        </div>
    );
}

/** Where customer email arrives and how it reaches this channel, for each provider. */
function ReceivingGuide({ setup: s, address, domain }: { setup: EmailChannelSetup; address: string; domain: string }) {
    return (
        <div className="space-y-3">
            <div>
                <h3 className="text-sm font-semibold text-foreground">1. Choose where customer email arrives</h3>
                <p className="text-[13px] text-muted-foreground">Customers write to <strong className="text-foreground">{address}</strong>. Your email provider receives it and hands it to this channel. Pick one:</p>
            </div>
            <div className="grid gap-3 md:grid-cols-3">
                <div className="rounded-md border border-border p-3 text-[13px]">
                    <div className="font-medium text-foreground">Forward from your mailbox</div>
                    <p className="mt-1 text-muted-foreground">Keep your current email host (for example Hostinger, Google Workspace or Microsoft 365). Create <strong className="text-foreground">{address}</strong> there as an alias or forwarder that sends a copy to your provider&apos;s receiving address (Resend address, or an address on your SendGrid parse subdomain).</p>
                    <p className="mt-1 text-xs text-muted-foreground">Best when {domain} already has a mail host. Many hosts only forward from an existing mailbox: then add the address as an alias of that mailbox and forward the mailbox.</p>
                </div>
                <div className="rounded-md border border-border p-3 text-[13px]">
                    <div className="font-medium text-foreground">A subdomain for support</div>
                    <p className="mt-1 text-muted-foreground">Point the MX record of a subdomain (for example <code>help.{domain}</code>) at your provider. Customers write to an address on it, like <code>support@help.{domain}</code>, and your main mailboxes stay untouched.</p>
                    <p className="mt-1 text-xs text-muted-foreground">Resend shows the MX record when you add a receiving domain. For SendGrid use <code>mx.sendgrid.net</code>, priority 10.</p>
                </div>
                <div className="rounded-md border border-border p-3 text-[13px]">
                    <div className="font-medium text-foreground">The provider&apos;s own address</div>
                    <p className="mt-1 text-muted-foreground">Resend gives every account a receiving address like <code>anything@&lt;id&gt;.resend.app</code>. Use it directly as the channel address to test, or as the target of a forwarder.</p>
                    <p className="mt-1 text-xs text-muted-foreground">Quickest to try. Customers see the provider&apos;s domain, so forward from your own address for real use.</p>
                </div>
            </div>

            <div>
                <h3 className="text-sm font-semibold text-foreground">2. Connect your provider to this channel</h3>
            </div>
            <Tabs defaultValue={s.outbound.connected && s.outbound.provider === "SENDGRID" ? "sendgrid" : "resend"}>
                <TabsList>
                    <TabsTrigger value="resend">Resend</TabsTrigger>
                    <TabsTrigger value="sendgrid">SendGrid</TabsTrigger>
                    <TabsTrigger value="other">Other forwarder</TabsTrigger>
                </TabsList>
                <TabsContent value="resend" className="mt-3 space-y-2">
                    <Steps>
                        <li>In Resend, open <strong>Webhooks</strong> and click <strong>Add webhook</strong>.</li>
                        <li>Paste this URL as the endpoint and choose only the event <strong>email.received</strong>:<div className="mt-1"><CodeLine value={s.inbound_url} label="inbound URL" /></div></li>
                        <li>Open the new webhook, copy its <strong>Signing secret</strong> (<code>whsec_…</code>), click <strong>{s.has_inbound_secret ? "Change secret" : "Set secret"}</strong> above and paste it.</li>
                        <li>Send a test email to <strong>{address}</strong>. It appears in the inbox and the channel shows <strong>Verified</strong>.</li>
                    </Steps>
                    <p className="text-xs text-muted-foreground">Resend calls the webhook for every email your Resend account receives. This channel keeps only mail sent to {address}; the rest is ignored.</p>
                </TabsContent>
                <TabsContent value="sendgrid" className="mt-3 space-y-2">
                    <Steps>
                        <li>Add an MX record for a subdomain you use only for receiving, for example <code>parse.{domain}</code> → <code>mx.sendgrid.net</code>, priority 10.</li>
                        <li>Click <strong>{s.has_inbound_secret ? "Change secret" : "Set secret"}</strong> above, then <strong>Generate secret</strong>. Copy the <strong>SendGrid Inbound Parse URL</strong> it shows (shown once; it contains the secret).</li>
                        <li>In SendGrid, open <strong>Settings → Inbound Parse</strong> and click <strong>Add Host &amp; URL</strong>. Pick the subdomain and paste the URL. Leave <strong>POST the raw, full MIME message</strong> off.</li>
                        <li>Forward <strong>{address}</strong> to any address on that subdomain (for example <code>support@parse.{domain}</code>), or use that address as the channel address.</li>
                        <li>Send a test email to <strong>{address}</strong>.</li>
                    </Steps>
                    <p className="text-xs text-muted-foreground">SendGrid cannot sign its requests, so the secret is part of the URL. Treat the URL like a password; generate a new secret to replace it. Attachments are not stored yet.</p>
                </TabsContent>
                <TabsContent value="other" className="mt-3 space-y-2">
                    <Steps>
                        <li>Click <strong>{s.has_inbound_secret ? "Change secret" : "Set secret"}</strong> above and <strong>Generate secret</strong>.</li>
                        <li>Have your forwarder POST each email as JSON to:<div className="mt-1"><CodeLine value={s.inbound_url} label="inbound URL" /></div></li>
                        <li>Body: <code>{"{ from, to[], subject, text, html?, message_id, in_reply_to?, references? }"}</code>. Header: <code>X-Logiq-Signature: t=&lt;unix&gt;,v1=&lt;hex HMAC-SHA256(secret, &quot;t.body&quot;)&gt;</code>.</li>
                    </Steps>
                </TabsContent>
            </Tabs>
        </div>
    );
}

/** How replies go out: the organization's email connection, from the channel address on an authenticated domain. */
function SendingGuide({ setup: s, domain }: { setup: EmailChannelSetup; domain: string }) {
    return (
        <div className="space-y-2">
            <h3 className="text-sm font-semibold text-foreground">3. Send replies from your address</h3>
            <Steps>
                <li>Connect <strong>Resend</strong>, <strong>SendGrid</strong> or <strong>SMTP</strong> in <Link to={Routes.admin.integrations} className="text-info hover:underline">Admin → Integrations</Link>{s.outbound.connected ? ` (connected: ${s.outbound.connection_name})` : ""}.</li>
                <li>Verify <strong>{domain}</strong> with that provider so replies are not marked as spam: in Resend add it under <strong>Domains</strong>; in SendGrid use <strong>Settings → Sender Authentication → Authenticate a domain</strong>. Add the DNS records they show.</li>
                <li>Replies go out from the channel address with the agent&apos;s name. When the customer answers, the reply comes back through step 2 and joins the same conversation.</li>
            </Steps>
        </div>
    );
}

function SecretDialog({ channelId, open, onOpenChange }: { channelId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
    const save = useSetEmailInboundSecret();
    const [value, setValue] = useState("");
    const [generated, setGenerated] = useState<{ secret: string; sendgrid: string | null } | null>(null);
    const close = (o: boolean) => {
        if (save.isPending) return;
        onOpenChange(o);
        if (!o) { setValue(""); setGenerated(null); }
    };
    const submit = (secret?: string) =>
        save.mutate(
            { id: channelId, secret },
            {
                // A generated secret (and its SendGrid URL) is shown once here; a pasted one closes the dialog.
                onSuccess: (r) => {
                    if (r.secret) setGenerated({ secret: r.secret, sendgrid: r.sendgrid_inbound_url });
                    else close(false);
                },
            },
        );
    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Inbound secret</DialogTitle>
                    <DialogDescription>Resend: paste your webhook&apos;s signing secret (whsec_…). SendGrid or another forwarder: generate one. The old secret stops working at once.</DialogDescription>
                </DialogHeader>
                {generated ? (
                    <div className="space-y-3">
                        <p className="text-xs text-muted-foreground">Shown once. Copy what you need now.</p>
                        {generated.sendgrid && (
                            <div className="space-y-1">
                                <Label>SendGrid Inbound Parse URL</Label>
                                <div className="flex items-center gap-2">
                                    <code className="min-w-0 flex-1 break-all rounded border border-border bg-secondary px-2 py-1 text-xs text-foreground">{generated.sendgrid}</code>
                                    <CopyButton size="icon-sm" variant="ghost" iconOnly text={generated.sendgrid} aria-label="Copy SendGrid URL" />
                                </div>
                            </div>
                        )}
                        <div className="space-y-1">
                            <Label>Secret (for other forwarders)</Label>
                            <div className="flex items-center gap-2">
                                <code className="min-w-0 flex-1 break-all rounded border border-border bg-secondary px-2 py-1 text-xs text-foreground">{generated.secret}</code>
                                <CopyButton size="icon-sm" variant="ghost" iconOnly text={generated.secret} aria-label="Copy secret" />
                            </div>
                            <p className="text-xs text-muted-foreground">Sign each request with header <code>X-Logiq-Signature: t=&lt;unix&gt;,v1=&lt;hex HMAC-SHA256(secret, &quot;t.body&quot;)&gt;</code>.</p>
                        </div>
                    </div>
                ) : (
                    <div className="space-y-2">
                        <Label htmlFor="inbound-secret">Resend signing secret</Label>
                        <Input id="inbound-secret" value={value} onChange={(e) => setValue(e.target.value)} placeholder="whsec_…" autoComplete="off" />
                    </div>
                )}
                <DialogFooter className="gap-2">
                    {generated ? (
                        <Button onClick={() => close(false)}>Done</Button>
                    ) : (
                        <>
                            <Button variant="outline" onClick={() => submit(undefined)} loading={save.isPending && !value}>Generate secret</Button>
                            <Button onClick={() => submit(value.trim())} disabled={value.trim().length < 16} loading={save.isPending && !!value}>Save</Button>
                        </>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
