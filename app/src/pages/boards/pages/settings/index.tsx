import { Page, PageHeader, Section } from "@/components/ui/page";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BoardGeneralAccessFormOptions, BoardShareRoleFormOptions } from "@/config/constants/dropdowns/boards/boards.options";
import { useBoardSettings, useUpdateBoardSettings } from "@/features/boards/hooks/use-boards";
import { TrashRetentionCard } from "@/components/trash/trash-retention-card";
import { PluginsSettings } from "@/pages/boards/components/extensions-dialog";
import type { BoardGeneralAccess, BoardRole } from "@/features/boards/interfaces/boards.interfaces";

const RETENTION = [30, 90, 180, 365];

/**
 * /boards/settings — organization policy for Boards (21 §12, §13): whether boards can be public to the organization,
 * the default access of new boards, how long autosaved versions are kept, and how long trashed boards stay restorable.
 * Saved on change.
 * @perm boards.settings.manage · trash period boards.trash.manage (read-only otherwise)
 * @api GET/PATCH /board-spaces/settings · GET /trash/settings · PUT /trash/settings/BOARDS · organization plugins: /boards/plugins (see PluginsSettings)
 */
export default function BoardSettingsPage() {
    const settings = useBoardSettings();
    const update = useUpdateBoardSettings();
    const s = settings.data;
    return (
        <Page width="narrow">
            <PageHeader title="Boards settings" documentTitle="Settings · Boards" description="Policy for every board in the organization." />
            {settings.isPending ? <Skeleton className="h-64 rounded-xl" /> : settings.isError || !s ? <ErrorState error={settings.error} card /> : (
                <div className="space-y-6">
                    <Section title="Access">
                        <div className="space-y-4 rounded-xl border bg-card p-4 text-card-foreground">
                            <div className="flex items-start justify-between gap-4">
                                <div><Label htmlFor="org-wide">Allow boards public to the organization</Label><p className="text-sm text-muted-foreground">Owners can let everyone in the organization open a board. Guests and external collaborators never get access this way.</p></div>
                                <Switch id="org-wide" checked={s.allow_organization_wide_boards} onCheckedChange={(v) => update.mutate({ allow_organization_wide_boards: v })} />
                            </div>
                            <div className="grid gap-3 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <Label>Default access of new boards</Label>
                                    <Select value={s.default_general_access} onValueChange={(v) => update.mutate({ default_general_access: v as BoardGeneralAccess })} disabled={!s.allow_organization_wide_boards}>
                                        <SelectTrigger aria-label="Default access"><SelectValue /></SelectTrigger>
                                        <SelectContent>{BoardGeneralAccessFormOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-1.5">
                                    <Label>Organization role</Label>
                                    <Select value={s.default_general_access_role} onValueChange={(v) => update.mutate({ default_general_access_role: v as BoardRole })}>
                                        <SelectTrigger aria-label="Default organization role"><SelectValue /></SelectTrigger>
                                        <SelectContent>{BoardShareRoleFormOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                                    </Select>
                                </div>
                            </div>
                        </div>
                    </Section>
                    <Section title="Version history">
                        <div className="space-y-1.5 rounded-xl border bg-card p-4 text-card-foreground">
                            <Label>Keep autosaved versions for</Label>
                            <Select value={String(s.checkpoint_retention_days)} onValueChange={(v) => update.mutate({ checkpoint_retention_days: Number(v) })}>
                                <SelectTrigger className="sm:w-48" aria-label="Autosave retention"><SelectValue /></SelectTrigger>
                                <SelectContent>{RETENTION.map((d) => <SelectItem key={d} value={String(d)}>{d} days</SelectItem>)}</SelectContent>
                            </Select>
                            <p className="text-sm text-muted-foreground">Named versions are kept until the board is deleted.</p>
                        </div>
                    </Section>
                    <Section title="Trash">
                        <TrashRetentionCard module="BOARDS" />
                    </Section>
                    <Section title="Plugins">
                        <div className="rounded-xl border bg-card p-4 text-card-foreground"><PluginsSettings /></div>
                    </Section>
                    {update.isError && <p className="text-sm text-destructive">{(update.error as Error).message}</p>}
                </div>
            )}
        </Page>
    );
}
