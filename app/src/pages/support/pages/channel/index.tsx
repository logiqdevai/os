import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Pencil, Trash2 } from "lucide-react";
import { Page, PageHeader, Section, KeyValueList } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ErrorState, PageSkeleton } from "@/components/ui/states";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { usePermission } from "@/hooks/use-permission";
import { formatDate } from "@/lib/format";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { SupportChannelTypeDescriptionOptions, SupportChannelTypeOptions } from "@/config/constants/dropdowns/support/support.options";
import { useChannel, useDeleteChannel, useUpdateChannel } from "@/features/support/hooks/use-support";
import { ChannelDialog } from "../channels/components/channel-dialog";
import { WidgetSetup } from "../channels/components/widget-setup";
import { EmailSetup } from "../channels/components/email-setup";
import { ChannelAutomationRow } from "../channels/components/channel-automation";
import { ApiChannelSetup, FormChannelSetup, PhoneChannelSetup } from "../channels/components/channel-type-setup";
import { DeveloperGuide } from "./components/developer-guide";
import { Routes } from "@/routes/routes";

const CHANNELS_TAB = `${Routes.support.channels}?tab=channels`;

/**
 * One support channel — /support/channels/:id. Overview, setup (widget snippet + appearance + page rules, the email
 * forwarding and sending status, the linked Docs form, the API endpoint and example, or Log a call), AI answers and office hours, the developer guide (JavaScript API, identity
 * verification), edit, pause and remove.
 * @route /support/channels/:id
 * @perm VIEW support.inboxes.read · edit / pause / remove / identity secret support.inboxes.manage · AI answers support.ai.configure
 * @api GET/PATCH/DELETE /support/channels/:id · PUT /support/channels/:id/page-rules · POST/DELETE /support/channels/:id/identity-secret
 * @mcp support_channels_delete, support_channels_page_rules_update, support_channels_automation_get
 * @audit support_channel.updated / .deleted / .identity_secret_set / .identity_secret_removed
 */
export default function ChannelPage() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const channel = useChannel(id);
    const update = useUpdateChannel();
    const remove = useDeleteChannel();
    const canManage = usePermission("support.inboxes.manage");
    const [editing, setEditing] = useState(false);
    const [removing, setRemoving] = useState(false);

    if (channel.isLoading) return <PageSkeleton />;
    if (channel.error || !channel.data) return <Page><ErrorState error={channel.error} onRetry={() => channel.refetch()} /></Page>;
    const c = channel.data;
    const isWidget = !!c.widget_key;
    const isEmail = c.type === "EMAIL";
    // The AI assistant and office hours only apply to channels customers chat or write on.
    const hasAutomation = c.type !== "FORM" && c.type !== "API" && c.type !== "PHONE";
    const typeItem = isEmail
        ? { label: "Address", value: c.email_address ?? "—" }
        : isWidget
            ? { label: "Allowed sites", value: c.allowed_origins.length ? c.allowed_origins.join(", ") : "Any site" }
            : c.type === "PHONE"
                ? { label: "Support number", value: c.phone_number ?? "Not set" }
                : null;
    const removeText: Partial<Record<typeof c.type, string>> = {
        EMAIL: "Emails forwarded to this channel stop arriving and replies can no longer be sent from its address.",
        WIDGET: "The snippet stops working on every site where it is installed.",
        LIVE_CHAT: "The snippet stops working on every site where it is installed.",
        FORM: "New responses to the form stop opening conversations. The form itself stays in Docs.",
        API: "Your systems can no longer create conversations with this channel id.",
        PHONE: "Calls can no longer be logged on this channel.",
        PORTAL: "Client portal messages stop arriving through this channel. The next portal message connects a new Client portal channel.",
    };

    return (
        <Page width="wide">
            <PageHeader
                back={{ to: CHANNELS_TAB, label: "Channels" }}
                title={c.name}
                description={SupportChannelTypeDescriptionOptions[c.type]}
                meta={
                    <>
                        <Badge variant="neutral">{getDropdownOptionLabel(SupportChannelTypeOptions, c.type)}</Badge>
                        {isEmail && (c.verified_at ? <Badge variant="success">Verified</Badge> : <Badge variant="warning">Not verified</Badge>)}
                        {!c.is_active && <Badge variant="neutral">Paused</Badge>}
                    </>
                }
                actions={
                    canManage && (
                        <>
                            <label className="flex items-center gap-2 text-[13px] text-muted-foreground">
                                Active
                                <Switch checked={c.is_active} onCheckedChange={(v) => update.mutate({ id: c.id, is_active: v })} aria-label="Channel active" />
                            </label>
                            <Button variant="outline" onClick={() => setEditing(true)}><Pencil /> Edit</Button>
                            <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setRemoving(true)}><Trash2 /> Remove</Button>
                        </>
                    )
                }
            />

            <div className="space-y-8">
                <Section title="Overview">
                    <KeyValueList
                        items={[
                            { label: "Inbox", value: c.inbox.name },
                            ...(typeItem ? [typeItem] : []),
                            { label: "Status", value: c.is_active ? "Active" : "Paused — receives nothing new" },
                            ...(c.created_at ? [{ label: "Connected", value: formatDate(c.created_at) }] : []),
                        ]}
                    />
                </Section>

                {isWidget && (
                    <Section title="Install on your website or app" description="Paste the snippet once; appearance and page rules apply without changing it.">
                        <WidgetSetup channel={c} canManage={canManage} />
                    </Section>
                )}

                {isEmail && (
                    <Section title="Email setup" description="Where customer emails come in, and how replies go out.">
                        <EmailSetup channel={c} canManage={canManage} />
                    </Section>
                )}

                {c.type === "FORM" && (
                    <Section title="Form" description="The Docs form customers fill in. Each response opens a conversation.">
                        <FormChannelSetup channel={c} />
                    </Section>
                )}

                {c.type === "API" && (
                    <Section title="Create conversations from your systems" description="Call the API with an API key and this channel's id.">
                        <ApiChannelSetup channel={c} />
                    </Section>
                )}

                {c.type === "PHONE" && (
                    <Section title="Phone calls" description="Log calls so every conversation with a customer is in one place.">
                        <PhoneChannelSetup channel={c} />
                    </Section>
                )}

                {hasAutomation && (
                    <Section title="Automation">
                        <ChannelAutomationRow channel={c} />
                    </Section>
                )}

                {isWidget && (
                    <Section title="Developer guide" description="Control the chat from your app's code, and pass in your logged-in users.">
                        <DeveloperGuide channel={c} canManage={canManage} />
                    </Section>
                )}
            </div>

            <ChannelDialog channel={c} open={editing} onOpenChange={setEditing} />
            <ConfirmationDialog
                isOpen={removing}
                onClose={() => setRemoving(false)}
                title={`Remove “${c.name}”?`}
                description={`${removeText[c.type] ?? ""} Existing conversations stay in the inbox. This cannot be undone.`.trim()}
                confirmText="Remove"
                variant="destructive"
                onConfirm={() => { remove.mutate(c.id, { onSuccess: () => navigate(CHANNELS_TAB) }); setRemoving(false); }}
            />
        </Page>
    );
}
