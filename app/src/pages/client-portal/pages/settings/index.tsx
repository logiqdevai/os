import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ColorPicker } from "@/components/ui/color-picker";
import { Page, PageHeader, Section } from "@/components/ui/page";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ErrorState, PageSkeleton } from "@/components/ui/states";
import { usePermission } from "@/hooks/use-permission";
import { SaveStatus } from "@/components/ui/save-status";
import { useAutosave } from "@/hooks/use-autosave";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { PortalFeatureOptions, PortalPermissionOptions } from "@/config/constants/dropdowns/portal/portal.options";
import { useCustomerRoles, usePortalSettings, useUpdatePortalSettings } from "@/features/client-portal/hooks/use-client-portal";
import type { PortalFeature, PortalSettings } from "@/features/client-portal/interfaces/client-portal.interfaces";
import { Routes } from "@/routes/routes";

/**
 * Portal settings & branding — /client-portal/settings (mockup 07-portal `settings`, `branding`, `access`).
 * @perm VIEW portal.users.read · edit portal.settings.manage (custom domain also organizations.domains.manage)
 */
export default function PortalSettingsPage() {
    const settings = usePortalSettings();
    if (settings.isLoading) return <PageSkeleton />;
    if (settings.error || !settings.data) return <Page><ErrorState error={settings.error} onRetry={() => settings.refetch()} /></Page>;
    return <SettingsForm s={settings.data} />;
}

function SettingsForm({ s }: { s: PortalSettings }) {
    const update = useUpdatePortalSettings();
    const roles = useCustomerRoles();
    const canEdit = usePermission("portal.settings.manage");
    const org = s.organization ?? { display_name: "", slug: "", logo_url: null, contact_email: null, primary_color: null };
    const override = (value: string, orgValue: string | null) => (value.trim() && value.trim() !== (orgValue ?? "") ? value.trim() : null);
    const init = () => ({
        enabled: s.enabled,
        features: { ...s.features },
        default_role_slug: s.default_role_slug,
        profile_changes_require_approval: s.profile_changes_require_approval,
        welcome_message: s.welcome_message ?? "",
        // The organization's values are the defaults: fields start with them and only differing values are stored as overrides.
        support_email: s.support_email ?? org.contact_email ?? "",
        portal_name: s.branding?.portal_name ?? org.display_name ?? "",
        primary_color: s.branding?.primary_color ?? org.primary_color ?? "",
    });
    const [f, setF] = useState(init);

    // Saves as you edit (no Save button); the status shows in the header.
    const payload = useMemo(
        () => ({
            enabled: f.enabled,
            features: f.features,
            default_role_slug: f.default_role_slug,
            profile_changes_require_approval: f.profile_changes_require_approval,
            welcome_message: f.welcome_message || null,
            support_email: override(f.support_email, org.contact_email),
            branding: Object.fromEntries(Object.entries({ portal_name: override(f.portal_name, org.display_name), primary_color: override(f.primary_color, org.primary_color) }).filter(([, v]) => v)) as Record<string, string>,
        }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [f],
    );
    const autosave = useAutosave({ value: payload, enabled: canEdit, save: (v) => update.mutateAsync(v) });

    return (
        <Page width="narrow">
            <PageHeader title="Portal settings" description="What clients see, how they join and how the portal looks." meta={<SaveStatus state={autosave} />} />
            <div className="space-y-6">
                <Section title="Access">
                    <div className="space-y-4 rounded-lg border border-border bg-card p-4">
                        <label className="flex items-center justify-between gap-3 text-[13px]"><span>Client portal is on<span className="block text-xs text-muted-foreground">Switch off to block every client from signing in.</span></span><Switch checked={f.enabled} disabled={!canEdit} onCheckedChange={(v) => setF({ ...f, enabled: v })} aria-label="Portal on" /></label>
                        <div className="space-y-1.5">
                            <Label>Default role for new portal users</Label>
                            <Select value={f.default_role_slug} disabled={!canEdit} onValueChange={(v) => setF({ ...f, default_role_slug: v })}>
                                <SelectTrigger aria-label="Default role"><SelectValue /></SelectTrigger>
                                <SelectContent>{roles.data?.map((r) => <SelectItem key={r.id} value={r.slug}>{r.name}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                        <label className="flex items-center justify-between gap-3 text-[13px]"><span>Review profile changes before they apply<span className="block text-xs text-muted-foreground">Otherwise client edits update the CRM immediately.</span></span><Switch checked={f.profile_changes_require_approval} disabled={!canEdit} onCheckedChange={(v) => setF({ ...f, profile_changes_require_approval: v })} aria-label="Review profile changes" /></label>
                    </div>
                </Section>

                <Section title="Features" description="Sections clients can open. Roles still decide what each person may do.">
                    <div className="grid gap-3 rounded-lg border border-border bg-card p-4 sm:grid-cols-2">
                        {PortalFeatureOptions.map((o) => (
                            <label key={o.id} className="flex items-center justify-between gap-3 text-[13px]">
                                {o.label}
                                <Switch checked={f.features[o.id as PortalFeature] ?? true} disabled={!canEdit} onCheckedChange={(v) => setF({ ...f, features: { ...f.features, [o.id]: v } })} aria-label={o.label} />
                            </label>
                        ))}
                    </div>
                </Section>

                <Section title="Branding & welcome">
                    <div className="space-y-4 rounded-lg border border-border bg-card p-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-1.5"><Label htmlFor="pname">Portal name</Label><Input id="pname" disabled={!canEdit} value={f.portal_name} onChange={(e) => setF({ ...f, portal_name: e.target.value })} placeholder={org.display_name} /></div>
                            <div className="space-y-1.5"><Label htmlFor="pemail">Support email</Label><Input id="pemail" type="email" disabled={!canEdit} value={f.support_email} onChange={(e) => setF({ ...f, support_email: e.target.value })} placeholder={org.contact_email ?? "support@example.com"} /></div>
                            <div className="space-y-1.5"><Label htmlFor="pcolor">Accent colour</Label><ColorPicker id="pcolor" label="Accent colour" disabled={!canEdit} value={f.primary_color} onChange={(v) => setF({ ...f, primary_color: v })} /></div>
                            <div className="space-y-1.5">
                                <Label>Logo</Label>
                                <div className="flex items-center gap-3">
                                    {org.logo_url ? <img src={org.logo_url} alt="" className="size-9 rounded-md border border-border bg-background object-contain" /> : <span className="grid size-9 place-items-center rounded-md bg-secondary text-sm font-medium text-foreground">{org.display_name.slice(0, 1)}</span>}
                                    <p className="text-xs text-muted-foreground">Your organization logo. <Link to={Routes.admin.branding} className="text-info hover:underline">Change it in Branding</Link></p>
                                </div>
                            </div>
                        </div>
                        <p className="text-xs text-muted-foreground">Empty fields use your organization's values.</p>
                        <div className="space-y-1.5"><Label htmlFor="pwelcome">Welcome message</Label><Textarea id="pwelcome" rows={3} disabled={!canEdit} value={f.welcome_message} onChange={(e) => setF({ ...f, welcome_message: e.target.value })} placeholder="Welcome! Here you can follow your projects and reach our team." /></div>
                    </div>
                </Section>

                <Section title="Customer roles" description="What each portal role can do. Roles are managed in Admin → Roles.">
                    <div className="space-y-3 rounded-lg border border-border bg-card p-4">
                        {roles.data?.map((r) => (
                            <div key={r.id} className="text-[13px]">
                                <div className="font-medium text-foreground">{r.name}</div>
                                <div className="text-xs text-muted-foreground">{r.permissions.length ? r.permissions.map((p) => getDropdownOptionLabel(PortalPermissionOptions, p)).join(" · ") : "No permissions"}</div>
                            </div>
                        ))}
                    </div>
                </Section>

            </div>
        </Page>
    );
}
