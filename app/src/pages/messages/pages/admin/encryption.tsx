import { useState } from "react";
import { KeyRound, ShieldCheck, ShieldOff } from "lucide-react";
import { Page, PageHeader, Section } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import { TableToolbar } from "@/components/ui/data-table";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { usePermission } from "@/hooks/use-permission";
import { formatDate } from "@/lib/format";
import { useEncryptionStatus, useRevokeEncryptionKey, useUpdateMessagingSettings } from "@/features/messaging/hooks/use-messaging-admin";
import type { EncryptionStatus } from "@/features/messaging/interfaces/messaging-admin.interfaces";
import { EncryptableKindOptions } from "@/config/constants/dropdowns/messaging/messaging-admin.options";
import { AdminNav } from "./admin-nav";
import type { EncryptableKind } from "@/features/messaging/interfaces/messaging.interfaces";

type Person = EncryptionStatus["data"][number];

/**
 * /messages/admin/encryption — end-to-end encryption policy and who has set up keys (12 §56). Admins never see
 * message content or private keys: they can only turn the feature on / off for new conversations and revoke a key set.
 * @perm messaging.encryption.manage (sensitive) · changing the policy also needs messaging.settings.manage
 * @api GET /messaging/encryption/status · PATCH /messaging/settings {encryption_enabled, encryption_allowed_kinds} · DELETE /messaging/encryption/keys/:userId
 * @audit messaging.encryption.policy_changed · messaging.encryption.key_revoked
 */
export default function EncryptionAdminPage() {
    const status = useEncryptionStatus();
    const save = useUpdateMessagingSettings();
    const revoke = useRevokeEncryptionKey();
    const canPolicy = usePermission("messaging.settings.manage");
    const [search, setSearch] = useState("");
    const [revoking, setRevoking] = useState<Person | null>(null);
    const s = status.data;

    const setPolicy = (dto: { encryption_enabled?: boolean; encryption_allowed_kinds?: EncryptableKind[] }) => save.mutate(dto);
    const toggleKind = (kind: EncryptableKind, on: boolean) => {
        if (!s) return;
        const kinds = on ? [...new Set([...s.policy.allowed_kinds, kind])] : s.policy.allowed_kinds.filter((k) => k !== kind);
        setPolicy({ encryption_allowed_kinds: kinds });
    };
    const people = (s?.data ?? []).filter((p) => !search || `${p.name} ${p.email ?? ""}`.toLowerCase().includes(search.toLowerCase()));

    return (
        <Page>
            <PageHeader title="End-to-end encryption" description="Encrypted conversations can only be read by their members. Administrators cannot read them or recover lost keys." />
            <AdminNav />
            {status.isPending ? <ListSkeleton /> : status.error ? <ErrorState error={status.error} onRetry={() => status.refetch()} /> : s && (
                <div className="space-y-6">
                    <Section title="Policy">
                        <div className="divide-y divide-border-soft rounded-lg border border-border bg-card">
                            <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                                <div className="space-y-0.5">
                                    <p className="text-[13px] font-medium text-foreground">Allow end-to-end encrypted conversations</p>
                                    <p className="text-xs text-muted-foreground">Turning it off only stops new encrypted conversations; existing ones stay encrypted and readable by their members.</p>
                                </div>
                                <Switch checked={s.policy.enabled} onCheckedChange={(v) => setPolicy({ encryption_enabled: v })} disabled={!canPolicy || save.isPending} aria-label="Allow end-to-end encrypted conversations" />
                            </div>
                            <div className="space-y-2 px-4 py-3">
                                <p className="text-[13px] font-medium text-foreground">Where encryption can be used</p>
                                <div className="grid gap-2 sm:grid-cols-2">
                                    {EncryptableKindOptions.map((o) => (
                                        <label key={o.id} className="flex items-start gap-2 text-[13px] text-foreground">
                                            <Checkbox checked={s.policy.allowed_kinds.includes(o.id)} onCheckedChange={(v) => toggleKind(o.id, v === true)} disabled={!canPolicy || !s.policy.enabled || save.isPending} className="mt-0.5" />
                                            <span><span className="block font-medium">{o.label}</span><span className="text-xs text-muted-foreground">{o.description}</span></span>
                                        </label>
                                    ))}
                                </div>
                            </div>
                        </div>
                        {!canPolicy && <p className="mt-2 text-xs text-muted-foreground">Changing the policy also needs messaging.settings.manage.</p>}
                    </Section>
                    <Section title={`People (${s.summary.set_up} of ${s.summary.members} set up)`}>
                        <TableToolbar search={search} onSearch={setSearch} placeholder="Search name or email…" />
                        {people.length === 0 ? (
                            <EmptyState icon={KeyRound} title="No one found" description="Try another name." />
                        ) : (
                            <ul className="divide-y divide-border-soft rounded-lg border border-border bg-card">
                                {people.map((p) => (
                                    <li key={p.user_id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                                        <div className="min-w-0 flex-1">
                                            <div className="truncate text-[13px] font-medium text-foreground">{p.name}</div>
                                            <div className="truncate text-xs text-muted-foreground">{p.email ?? p.job_title ?? ""}</div>
                                        </div>
                                        {p.key ? (
                                            <Badge variant="success"><ShieldCheck className="size-3" /> Set up {formatDate(p.key.created_at)}</Badge>
                                        ) : (
                                            <Badge variant="neutral">Not set up</Badge>
                                        )}
                                        {p.revoked_count > 0 && <span className="text-xs text-muted-foreground">{p.revoked_count} earlier {p.revoked_count === 1 ? "key" : "keys"}</span>}
                                        {p.key && <Button variant="ghost" size="sm" className="text-danger hover:text-danger" onClick={() => setRevoking(p)}><ShieldOff /> Revoke</Button>}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Section>
                </div>
            )}
            <ConfirmationDialog
                isOpen={!!revoking}
                onClose={() => setRevoking(null)}
                title={`Revoke ${revoking?.name ?? ""}'s encryption keys?`}
                description="Use this for a lost device or when someone leaves. Their conversations switch to new keys the next time someone writes. They can set up new keys, and other members' apps then share the history with them again."
                confirmText="Revoke keys"
                variant="destructive"
                onConfirm={() => { if (revoking) revoke.mutate(revoking.user_id); setRevoking(null); }}
            />
        </Page>
    );
}
