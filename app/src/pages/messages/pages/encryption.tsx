import { useEffect, useState, type FormEvent } from "react";
import { KeyRound, Lock, LockKeyhole, LockOpen, RotateCcw, ShieldCheck } from "lucide-react";
import { Page, PageHeader, Section } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { PageSkeleton } from "@/components/ui/states";
import { toast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatDate } from "@/lib/format";
import { fingerprint, safetyCode, WrongSecretError } from "@/lib/e2ee/crypto";
import { useE2EE } from "../components/encryption/e2ee-context";
import { PassphraseFields, RecoveryKeyPanel, passphraseProblem } from "../components/encryption/encryption-dialog";

type Action = "passphrase" | "recovery" | null;

/**
 * /messages/encryption — my end-to-end encryption keys (12 §56): status on this device, my safety code, change the
 * passphrase, issue a new recovery key, lock this device, reset. Keys are made and opened in the browser only.
 * @perm messaging.messages.read (unlock, change) · messaging.encryption.use (set up, reset)
 * @api GET|POST|PATCH /messaging/encryption/keys/me
 * @audit messaging.encryption.passphrase_changed · recovery_key_regenerated · keys_reset
 */
export default function EncryptionPage() {
    const e = useE2EE();
    const [action, setAction] = useState<Action>(null);
    const [code, setCode] = useState<string | null>(null);
    const b = e.bundle;
    useEffect(() => {
        if (b) void fingerprint(b.public_agreement_key, b.public_signing_key).then((hex) => setCode(safetyCode(hex)));
    }, [b]);
    if (e.status === "loading") return <PageSkeleton />;

    const state = {
        unsupported: { badge: <Badge variant="danger">Not supported</Badge>, text: "This browser cannot use end-to-end encryption. Use a current version of Chrome, Edge, Firefox or Safari." },
        not_set_up: { badge: <Badge variant="neutral">Not set up</Badge>, text: e.policy?.enabled ? "Set up encryption to read and send encrypted messages." : "Your organization has not turned on encrypted conversations." },
        locked: { badge: <Badge variant="warning"><Lock className="size-3" /> Locked on this device</Badge>, text: "Enter your passphrase to read and send encrypted messages here." },
        ready: { badge: <Badge variant="success"><LockOpen className="size-3" /> Unlocked on this device</Badge>, text: "Encrypted messages open on this device. Signing out locks it again." },
    }[e.status];

    return (
        <Page>
            <PageHeader title="Encryption" description="Your keys for end-to-end encrypted conversations. Only you can open them, with your passphrase or recovery key." />
            <div className="space-y-6">
                <Section title="This device">
                    <div className="space-y-3 rounded-lg border border-border bg-card p-4">
                        <div className="flex flex-wrap items-center gap-2">
                            <LockKeyhole className="size-5 text-success" />
                            {state.badge}
                        </div>
                        <p className="text-[13px] text-muted-foreground">{state.text}</p>
                        <div className="flex flex-wrap gap-2">
                            {e.status === "not_set_up" && e.canUse && e.policy?.enabled && <Button onClick={() => e.openDialog("setup")}>Set up encryption</Button>}
                            {e.status === "locked" && <Button onClick={() => e.openDialog("unlock")}>Unlock</Button>}
                            {e.status === "ready" && <Button variant="outline" onClick={() => void e.lock()}><Lock /> Lock this device</Button>}
                        </div>
                        {e.lastRevoked && e.status === "not_set_up" && (
                            <p className="text-xs text-warning">Your earlier keys were {e.lastRevoked.revoke_reason === "reset" ? "reset" : "revoked by an administrator"}{e.lastRevoked.revoked_at ? ` on ${formatDate(e.lastRevoked.revoked_at)}` : ""}. Set up new keys; other members' apps share the history with you again.</p>
                        )}
                    </div>
                </Section>
                {b && (
                    <Section title="Your keys">
                        <div className="divide-y divide-border-soft rounded-lg border border-border bg-card">
                            <div className="flex flex-col gap-1 px-4 py-3">
                                <p className="flex items-center gap-1.5 text-[13px] font-medium text-foreground"><ShieldCheck className="size-4 text-success" /> Safety code</p>
                                <code className="font-mono text-sm tracking-wide text-foreground" data-testid="my-safety-code">{code ?? "…"}</code>
                                <p className="text-xs text-muted-foreground">People in your encrypted conversations see the same code next to your name. Compare it to be sure nobody swapped your key, then mark each other as verified in the conversation's members list. Created {formatDate(b.created_at)}.</p>
                            </div>
                            <ActionRow icon={KeyRound} label="Change passphrase" hint="Needs your current passphrase." onClick={() => setAction("passphrase")} />
                            <ActionRow icon={RotateCcw} label="New recovery key" hint="The old recovery key stops working." onClick={() => setAction("recovery")} />
                            {e.canUse && <ActionRow icon={RotateCcw} label="Reset keys" hint="Only if you lost both your passphrase and recovery key." onClick={() => e.openDialog("unlock")} danger />}
                        </div>
                    </Section>
                )}
            </div>
            <ChangeDialog action={action} onClose={() => setAction(null)} />
        </Page>
    );
}

function ActionRow({ icon: Icon, label, hint, onClick, danger }: { icon: typeof KeyRound; label: string; hint: string; onClick: () => void; danger?: boolean }) {
    return (
        <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
                <p className="text-[13px] font-medium text-foreground">{label}</p>
                <p className="text-xs text-muted-foreground">{hint}</p>
            </div>
            <Button variant="outline" size="sm" onClick={onClick} className={danger ? "text-danger hover:text-danger" : undefined}><Icon /> {label}</Button>
        </div>
    );
}

/** Change the passphrase or issue a new recovery key (both start with the current passphrase). */
function ChangeDialog({ action, onClose }: { action: Action; onClose: () => void }) {
    const e = useE2EE();
    const [current, setCurrent] = useState("");
    const [pass, setPass] = useState("");
    const [confirm, setConfirm] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [newKey, setNewKey] = useState<string | null>(null);
    useEffect(() => { setCurrent(""); setPass(""); setConfirm(""); setError(null); setNewKey(null); }, [action]);

    const submit = async (ev: FormEvent) => {
        ev.preventDefault();
        if (action === "passphrase") {
            const problem = passphraseProblem(pass, confirm);
            if (problem) return setError(problem);
        }
        setBusy(true);
        setError(null);
        try {
            if (action === "passphrase") {
                await e.changePassphrase(current, pass);
                toast({ title: "Passphrase changed" });
                onClose();
            } else setNewKey(await e.newRecoveryKey(current));
        } catch (err) {
            setError(err instanceof WrongSecretError ? "That passphrase is not right." : getApiErrorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog open={!!action} onOpenChange={(o) => !o && !busy && !newKey && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>{action === "passphrase" ? "Change passphrase" : newKey ? "Save your new recovery key" : "New recovery key"}</DialogTitle>
                    <DialogDescription>{action === "passphrase" ? "Your keys stay the same; only the passphrase that opens them changes." : "Your old recovery key stops working once the new one is saved."}</DialogDescription>
                </DialogHeader>
                {newKey ? <RecoveryKeyPanel recoveryKey={newKey} onDone={onClose} /> : (
                    <form onSubmit={submit} className="space-y-4">
                        <label className="block space-y-1.5">
                            <span className="text-[13px] font-medium text-foreground">Current passphrase</span>
                            <Input type="password" autoComplete="current-password" autoFocus value={current} onChange={(ev) => setCurrent(ev.target.value)} />
                        </label>
                        {action === "passphrase" && <PassphraseFields value={pass} confirm={confirm} onChange={setPass} onConfirm={setConfirm} label="New passphrase" />}
                        {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
                        <DialogFooter>
                            <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
                            <Button type="submit" loading={busy}>{action === "passphrase" ? "Change passphrase" : "Create recovery key"}</Button>
                        </DialogFooter>
                    </form>
                )}
            </DialogContent>
        </Dialog>
    );
}
