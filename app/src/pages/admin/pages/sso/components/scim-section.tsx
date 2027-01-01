import { useState } from "react";
import { KeyRound, MoreHorizontal, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/ui/states";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { formatDateTime } from "@/lib/format";
import { ScimTokenExpiryOptions } from "@/config/constants/dropdowns/admin/sso-form.options";
import { useCreateScimToken, useRevokeScimToken, useRotateScimToken } from "@/features/admin/sso/hooks/use-sso";
import type { ScimToken, SsoConfiguration } from "@/features/admin/sso/interfaces/sso.interfaces";
import { CopyField } from "@/components/ui/copy-field";
import { SecretOnceDialog } from "@/pages/admin/components/secret-once-dialog";

/**
 * SCIM provisioning of one identity provider (mockup 01-admin `sso` SCIM card, spec §68).
 * @perm organizations.sso.manage
 * @api POST /sso-configurations/:id/scim-tokens (token returned once) · POST …/scim-tokens/:tokenId/rotate · DELETE …/scim-tokens/:tokenId
 * @mcp organizations_sso_scim_tokens_list, organizations_sso_scim_tokens_revoke*
 */
export function ScimSection({ provider: p }: { provider: SsoConfiguration }) {
    const [creating, setCreating] = useState(false);
    const [secret, setSecret] = useState<string | null>(null);
    const [rotating, setRotating] = useState<ScimToken | null>(null);
    const [revoking, setRevoking] = useState<ScimToken | null>(null);
    const rotate = useRotateScimToken();
    const revoke = useRevokeScimToken();
    const scim = p.scim;

    return (
        <div className="space-y-3 border-t border-border-soft p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h3 className="text-[13px] font-medium text-foreground">SCIM provisioning</h3>
                    <p className="text-xs text-muted-foreground">
                        Your identity provider creates, updates and deactivates members on your verified domains, and pushes groups. Group names are matched against the group mappings above.
                    </p>
                </div>
                <Button size="sm" variant="outline" onClick={() => setCreating(true)}><Plus /> Create token</Button>
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
                <div className="space-y-1.5">
                    <div className="text-xs text-muted-foreground">SCIM base URL</div>
                    <CopyField value={scim.base_url} label="SCIM base URL" />
                </div>
                <div className="flex items-end gap-6 text-[13px] text-muted-foreground">
                    <div>Last sync <span className="text-foreground">{scim.last_synced_at ? formatDateTime(scim.last_synced_at) : "Never"}</span></div>
                    <div>Groups pushed <span className="text-foreground">{scim.groups}</span></div>
                </div>
            </div>
            {scim.tokens.length === 0 ? (
                <EmptyState compact icon={KeyRound} title="No SCIM token" description="Create a token, then paste it with the base URL into your identity provider’s provisioning settings." />
            ) : (
                <div className="overflow-x-auto rounded-md border border-border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Name</TableHead>
                                <TableHead>Token</TableHead>
                                <TableHead className="hidden md:table-cell">Created</TableHead>
                                <TableHead className="hidden sm:table-cell">Last used</TableHead>
                                <TableHead className="hidden lg:table-cell">Expires</TableHead>
                                <TableHead className="w-10"><span className="sr-only">Actions</span></TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {scim.tokens.map((t) => (
                                <TableRow key={t.id}>
                                    <TableCell>{t.name}</TableCell>
                                    <TableCell className="font-mono text-xs">{t.token_prefix}…</TableCell>
                                    <TableCell className="hidden md:table-cell">{formatDateTime(t.created_at)}</TableCell>
                                    <TableCell className="hidden sm:table-cell">{t.last_used_at ? formatDateTime(t.last_used_at) : <span className="text-muted-foreground">Never</span>}</TableCell>
                                    <TableCell className="hidden lg:table-cell">{t.expires_at ? formatDateTime(t.expires_at) : <span className="text-muted-foreground">Never</span>}</TableCell>
                                    <TableCell>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Actions for ${t.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuItem onSelect={() => setRotating(t)}><RefreshCw /> Rotate</DropdownMenuItem>
                                                <DropdownMenuItem className="text-danger focus:text-danger" onSelect={() => setRevoking(t)}><Trash2 /> Revoke</DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            )}
            <CreateTokenDialog open={creating} configId={p.id} onOpenChange={setCreating} onCreated={setSecret} />
            <SecretOnceDialog
                secret={secret}
                title="SCIM token created"
                warning="Anyone with this token can create, change and deactivate members on your verified domains. Revoke it if it leaks."
                onClose={() => setSecret(null)}
            />
            <ConfirmationDialog
                isOpen={!!rotating}
                onClose={() => setRotating(null)}
                title={`Rotate ${rotating?.name}?`}
                description="A new token is created and shown once. The current token stops working at once, so update your identity provider right away."
                confirmText="Rotate"
                onConfirm={() => {
                    if (rotating) rotate.mutate({ configId: p.id, tokenId: rotating.id }, { onSuccess: (res) => setSecret(res.token) });
                    setRotating(null);
                }}
            />
            <ConfirmationDialog
                isOpen={!!revoking}
                onClose={() => setRevoking(null)}
                title={`Revoke ${revoking?.name}?`}
                description="Your identity provider can no longer provision members with this token. Members already provisioned stay."
                confirmText="Revoke"
                variant="destructive"
                onConfirm={() => {
                    if (revoking) revoke.mutate({ configId: p.id, tokenId: revoking.id });
                    setRevoking(null);
                }}
            />
        </div>
    );
}

function CreateTokenDialog({ open, configId, onOpenChange, onCreated }: { open: boolean; configId: string; onOpenChange: (open: boolean) => void; onCreated: (token: string) => void }) {
    const create = useCreateScimToken();
    const [name, setName] = useState("");
    const [expiry, setExpiry] = useState<string>("never");
    const close = () => {
        onOpenChange(false);
        setName("");
        setExpiry("never");
    };
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim()) return;
        const days = expiry === "never" ? null : Number(expiry);
        create.mutate({ configId, name: name.trim(), expires_in_days: days }, { onSuccess: (res) => { close(); onCreated(res.token); } });
    };
    return (
        <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
            <DialogContent className="sm:max-w-md">
                <form onSubmit={submit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle>Create SCIM token</DialogTitle>
                        <DialogDescription>The token is shown once. Paste it into your identity provider as the bearer token.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-1.5">
                        <Label htmlFor="scim-token-name">Name</Label>
                        <Input id="scim-token-name" value={name} maxLength={120} placeholder="Okta provisioning" onChange={(e) => setName(e.target.value)} autoFocus />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="scim-token-expiry">Expires</Label>
                        <Select value={expiry} onValueChange={setExpiry}>
                            <SelectTrigger id="scim-token-expiry"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                {ScimTokenExpiryOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
                        <Button type="submit" disabled={!name.trim()} loading={create.isPending}>Create token</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
