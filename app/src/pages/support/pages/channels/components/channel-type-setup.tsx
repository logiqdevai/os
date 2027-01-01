import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ExternalLink, KeyRound, PhoneCall, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CodeBlock } from "@/components/ui/code-block";
import { CopyButton } from "@/components/ui/copy-button";
import { KeyValueList } from "@/components/ui/page";
import { Skeleton } from "@/components/ui/skeleton";
import { usePermission } from "@/hooks/use-permission";
import { getApiErrorMessage } from "@/lib/api-error";
import { environments } from "@/config/environments";
import { useForm as useDocsForm } from "@/features/docs/hooks/use-docs";
import { useChannels } from "@/features/support/hooks/use-support";
import type { SupportChannel } from "@/features/support/interfaces/support.interfaces";
import { LogCallDialog } from "@/pages/support/components/log-call-dialog";
import { Routes } from "@/routes/routes";

function Notice({ children }: { children: React.ReactNode }) {
    return (
        <p className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning-soft px-3 py-2 text-[13px] text-foreground">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden /> <span>{children}</span>
        </p>
    );
}

/** Replies to form, API and phone conversations go out by email from the inbox's email channel. */
function useInboxHasEmail(channel: SupportChannel) {
    const channels = useChannels();
    return { loading: channels.isLoading, has: !!channels.data?.some((c) => c.inbox_id === channel.inbox_id && c.type === "EMAIL" && c.is_active && c.email_address) };
}

function ReplyByEmailNote({ channel }: { channel: SupportChannel }) {
    const email = useInboxHasEmail(channel);
    if (email.loading || email.has) return null;
    return <Notice>The {channel.inbox.name} inbox has no active email channel, so your replies can&apos;t reach customers. Connect an email channel to this inbox.</Notice>;
}

/**
 * FORM channel: the linked Docs form, its public link, and what stops responses from arriving or replies from reaching
 * the customer (form not published, no Email question, inbox without email).
 * @perm VIEW support.inboxes.read · form details docs.forms.read · @api GET /docs/forms/:id
 */
export function FormChannelSetup({ channel }: { channel: SupportChannel }) {
    const canForms = usePermission("docs.forms.read");
    const form = useDocsForm(canForms ? channel.form_id ?? undefined : undefined);
    if (!channel.form_id) return <Notice>No form is linked. Edit the channel and pick a Docs form.</Notice>;
    if (!canForms) return <p className="text-[13px] text-muted-foreground">A Docs form is linked. You need permission to read Docs forms to see it.</p>;
    if (form.isLoading) return <Skeleton className="h-24 w-full max-w-xl" />;
    if (form.error || !form.data) return <Notice>The linked form could not be loaded ({getApiErrorMessage(form.error)}). It may have been deleted: edit the channel and pick another form.</Notice>;
    const f = form.data;
    const publicUrl = `${window.location.origin}/f/${f.id}`;
    const hasEmail = f.fields_schema.some((q) => q.type === "EMAIL" && q.visible !== false);
    return (
        <div className="space-y-4">
            <KeyValueList
                items={[
                    { label: "Form", value: <Link className="font-medium text-primary hover:underline" to={Routes.docs.form(f.id)}>{f.name}</Link> },
                    { label: "Status", value: <Badge variant={f.status === "PUBLISHED" ? "success" : "neutral"}>{f.status === "PUBLISHED" ? "Accepting responses" : f.status.toLowerCase()}</Badge> },
                    {
                        label: "Public link",
                        value: f.public_link_enabled
                            ? <span className="flex min-w-0 items-center gap-1"><a href={publicUrl} target="_blank" rel="noreferrer" className="truncate text-primary hover:underline">{publicUrl}</a><CopyButton text={publicUrl} iconOnly size="icon-sm" variant="ghost" /><ExternalLink className="size-3.5 text-muted-foreground" aria-hidden /></span>
                            : "None: only signed-in members can fill it in. A form gets a public link when it's published with anonymous responses on.",
                    },
                ]}
            />
            <p className="text-[13px] text-muted-foreground">Each response opens a conversation in <span className="font-medium text-foreground">{channel.inbox.name}</span>. The answers are its first message, and the name and email questions become the customer. Your replies go to the customer by email.</p>
            {f.status !== "PUBLISHED" && <Notice>The form is not published, so it accepts no responses. Publish it in Docs → Forms.</Notice>}
            {!hasEmail && <Notice>The form has no Email question. Add one so your replies can reach the customer{f.is_anonymous ? "" : " (responses from signed-in members use their account email)"}.</Notice>}
            <ReplyByEmailNote channel={channel} />
        </div>
    );
}

/**
 * API channel: the channel id, the endpoint and a ready-to-run example for creating conversations from your own systems.
 * @perm VIEW support.inboxes.read · API keys organizations.api_keys.manage · @api POST /support/conversations · @mcp support_conversations_create
 */
export function ApiChannelSetup({ channel }: { channel: SupportChannel }) {
    const canKeys = usePermission("organizations.api_keys.manage");
    const endpoint = `${environments.API_URL}support/conversations`;
    const curl = `curl -X POST ${endpoint} \\
  -H "X-API-Key: YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "channel_id": "${channel.id}",
    "first_message_kind": "CUSTOMER",
    "subject": "Order #1042 has not arrived",
    "customer_name": "Jane Smith",
    "customer_email": "jane@client.com",
    "body": "Hi, my order was due on Monday and I have not received it yet."
  }'`;
    return (
        <div className="space-y-4">
            <KeyValueList
                items={[
                    { label: "Channel id", value: <span className="flex items-center gap-1"><code className="font-mono text-[13px]">{channel.id}</code><CopyButton text={channel.id} iconOnly size="icon-sm" variant="ghost" /></span> },
                    { label: "Endpoint", value: <span className="flex min-w-0 items-center gap-1"><code className="truncate font-mono text-[13px]">POST {endpoint}</code><CopyButton text={endpoint} iconOnly size="icon-sm" variant="ghost" /></span> },
                ]}
            />
            <p className="text-[13px] text-muted-foreground">
                Send <code className="font-mono">channel_id</code> with each new conversation. It lands in <span className="font-medium text-foreground">{channel.inbox.name}</span> and is counted on this channel. Use <code className="font-mono">first_message_kind: &quot;CUSTOMER&quot;</code> for a request from a customer. The API key needs the <code className="font-mono">support.conversations.create</code> permission. AI agents can do the same with the <code className="font-mono">support_conversations_create</code> MCP tool.
            </p>
            <CodeBlock code={curl} language="bash" />
            <div className="flex flex-wrap items-center gap-2">
                {canKeys && <Button asChild variant="outline" size="sm"><Link to={Routes.admin.apiKeys}><KeyRound /> Manage API keys</Link></Button>}
                <span className="text-xs text-muted-foreground">Your replies go to the customer by email when the conversation has their address.</span>
            </div>
            <ReplyByEmailNote channel={channel} />
        </div>
    );
}

/**
 * PHONE channel: the support number and "Log a call" (opens the new conversation).
 * @perm VIEW support.inboxes.read · log support.conversations.create · @api POST /support/conversations/calls
 */
export function PhoneChannelSetup({ channel }: { channel: SupportChannel }) {
    const canLog = usePermission("support.conversations.create");
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    return (
        <div className="space-y-4">
            <p className="text-[13px] text-muted-foreground">
                Calls aren&apos;t recorded automatically. After a call, log it here or with <span className="font-medium text-foreground">Log a call</span> in the inbox: who called, how long, and what was said. Each call opens a conversation in <span className="font-medium text-foreground">{channel.inbox.name}</span>, and later calls with the same customer can be added to it. When the customer has an email, your replies go to them by email.
            </p>
            {canLog && <Button onClick={() => setOpen(true)} disabled={!channel.is_active}><PhoneCall /> Log a call</Button>}
            <LogCallDialog open={open} onOpenChange={setOpen} channelId={channel.id} onLogged={(cid) => navigate(Routes.support.conversation(cid))} />
        </div>
    );
}
