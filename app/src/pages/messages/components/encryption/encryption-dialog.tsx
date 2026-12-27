import { useEffect, useState, type FormEvent } from "react";
import { Copy, Download, KeyRound, LockKeyhole, ShieldCheck } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/api-error";
import { WrongSecretError } from "@/lib/e2ee/crypto";
import { useE2EE } from "./e2ee-context";

export const MIN_PASSPHRASE = 10;

/** Passphrase + confirmation fields (shared by setup, recovery, reset and change). */
export function PassphraseFields({ value, confirm, onChange, onConfirm, label = "Passphrase", autoFocus }: { value: string; confirm: string; onChange: (v: string) => void; onConfirm: (v: string) => void; label?: string; autoFocus?: boolean }) {
    return (
        <div className="space-y-3">
            <label className="block space-y-1.5">
                <span className="text-[13px] font-medium text-foreground">{label}</span>
                <Input type="password" autoComplete="new-password" autoFocus={autoFocus} value={value} onChange={(e) => onChange(e.target.value)} aria-describedby="e2ee-pass-hint" />
                <span id="e2ee-pass-hint" className="block text-xs text-muted-foreground">At least {MIN_PASSPHRASE} characters. A few unrelated words are easy to remember and hard to guess.</span>
            </label>
            <label className="block space-y-1.5">
                <span className="text-[13px] font-medium text-foreground">Repeat {label.toLowerCase()}</span>
                <Input type="password" autoComplete="new-password" value={confirm} onChange={(e) => onConfirm(e.target.value)} />
            </label>
        </div>
    );
}

export const passphraseProblem = (value: string, confirm: string) =>
    value.length < MIN_PASSPHRASE ? `Use at least ${MIN_PASSPHRASE} characters` : value !== confirm ? "The two passphrases are different" : null;

/** Shows a new recovery key once: copy, download, and confirm it is saved. */
export function RecoveryKeyPanel({ recoveryKey, onDone, doneLabel = "Done" }: { recoveryKey: string; onDone: () => void; doneLabel?: string }) {
    const [saved, setSaved] = useState(false);
    const copy = async () => {
        await navigator.clipboard.writeText(recoveryKey);
        toast({ title: "Recovery key copied" });
    };
    const download = () => {
        const blob = new Blob([`Messages recovery key\n\n${recoveryKey}\n\nKeep it somewhere safe. It opens your encrypted messages if you forget your passphrase.\n`], { type: "text/plain" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "messages-recovery-key.txt";
        a.click();
        URL.revokeObjectURL(a.href);
    };
    return (
        <div className="space-y-4">
            <div className="rounded-lg border border-warning/40 bg-warning-soft p-3 text-[13px] text-foreground">
                This is the only time the recovery key is shown. Nobody, not even an administrator, can recover your encrypted messages without it or your passphrase.
            </div>
            <code data-testid="recovery-key" className="block select-all break-all rounded-lg border border-border bg-secondary p-3 text-center font-mono text-sm tracking-wide text-foreground">{recoveryKey}</code>
            <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" onClick={copy}><Copy /> Copy</Button>
                <Button type="button" variant="outline" size="sm" onClick={download}><Download /> Download</Button>
            </div>
            <label className="flex items-start gap-2 text-[13px] text-foreground">
                <Checkbox checked={saved} onCheckedChange={(v) => setSaved(v === true)} className="mt-0.5" />
                I saved my recovery key somewhere safe.
            </label>
            <DialogFooter>
                <Button type="button" onClick={onDone} disabled={!saved}>{doneLabel}</Button>
            </DialogFooter>
        </div>
    );
}

type Mode = "setup" | "unlock" | "recover" | "reset" | "recovery_key";

/**
 * 12 §56 Set up / unlock end-to-end encryption on this device.
 * @perm messaging.encryption.use (setup, reset) · messaging.messages.read (unlock) · @api GET|POST|PATCH /messaging/encryption/keys/me
 * @states setup → recovery key; unlock (passphrase) → recover (recovery key + new passphrase) → reset (new keys, history comes back from other members)
 * @audit messaging.encryption.keys_created / keys_reset / recovery_used
 */
export function EncryptionDialog() {
    const e = useE2EE();
    const open = e.dialog !== null;
    const [mode, setMode] = useState<Mode>("unlock");
    const [pass, setPass] = useState("");
    const [confirm, setConfirm] = useState("");
    const [recovery, setRecovery] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [newKey, setNewKey] = useState<string | null>(null);

    useEffect(() => {
        if (!open) return;
        setMode(e.dialog === "setup" ? "setup" : e.dialog === "reset" ? "reset" : "unlock");
        setPass(""); setConfirm(""); setRecovery(""); setError(null); setNewKey(null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const run = async (fn: () => Promise<void>) => {
        setBusy(true);
        setError(null);
        try {
            await fn();
        } catch (err) {
            setError(err instanceof WrongSecretError ? (mode === "recover" ? "That recovery key does not match." : "That passphrase is not right.") : getApiErrorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const submit = (ev: FormEvent) => {
        ev.preventDefault();
        if (busy) return;
        if (mode === "unlock") return void run(async () => { await e.unlock(pass); e.closeDialog(); });
        const problem = passphraseProblem(pass, confirm);
        if (problem) return setError(problem);
        if (mode === "setup" || mode === "reset") return void run(async () => { setNewKey(await (mode === "setup" ? e.setup(pass) : e.reset(pass))); setMode("recovery_key"); });
        if (mode === "recover") return void run(async () => { await e.recover(recovery, pass); e.closeDialog(); toast({ title: "Encryption unlocked", description: "Your passphrase was changed." }); });
    };

    const title = { setup: "Set up encrypted messages", unlock: "Unlock encrypted messages", recover: "Use your recovery key", reset: "Reset your encryption keys", recovery_key: "Save your recovery key" }[mode];
    const description = {
        setup: "Encrypted conversations can only be read by their members. Choose a passphrase: it unlocks your keys on each device you use.",
        unlock: "Enter your encryption passphrase to read and send encrypted messages on this device.",
        recover: "Enter your recovery key, then choose a new passphrase.",
        reset: "New keys are created and the old ones stop working. Other members' apps share the conversation history with your new keys when they are online; messages nobody can share again stay unreadable.",
        recovery_key: "Write it down or download it. You need it if you forget your passphrase.",
    }[mode];
    const Icon = mode === "recovery_key" ? ShieldCheck : mode === "recover" ? KeyRound : LockKeyhole;

    return (
        <Dialog open={open} onOpenChange={(o) => !o && !busy && mode !== "recovery_key" && e.closeDialog()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2"><Icon className="size-5 text-success" /> {title}</DialogTitle>
                    <DialogDescription>{description}</DialogDescription>
                </DialogHeader>
                {mode === "recovery_key" && newKey ? (
                    <RecoveryKeyPanel recoveryKey={newKey} onDone={e.closeDialog} />
                ) : (
                    <form onSubmit={submit} className="space-y-4">
                        {mode === "unlock" && (
                            <label className="block space-y-1.5">
                                <span className="text-[13px] font-medium text-foreground">Passphrase</span>
                                <Input type="password" autoComplete="current-password" autoFocus value={pass} onChange={(ev) => setPass(ev.target.value)} />
                            </label>
                        )}
                        {mode === "recover" && (
                            <label className="block space-y-1.5">
                                <span className="text-[13px] font-medium text-foreground">Recovery key</span>
                                <Input autoFocus value={recovery} onChange={(ev) => setRecovery(ev.target.value)} placeholder="XXXX-XXXX-XXXX-…" className="font-mono" spellCheck={false} />
                            </label>
                        )}
                        {(mode === "setup" || mode === "recover" || mode === "reset") && (
                            <PassphraseFields value={pass} confirm={confirm} onChange={setPass} onConfirm={setConfirm} label={mode === "setup" ? "Passphrase" : "New passphrase"} autoFocus={mode !== "recover"} />
                        )}
                        {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
                        {mode === "unlock" && (
                            <div className="flex flex-col items-start gap-1 text-[13px]">
                                <button type="button" className="text-primary hover:underline" onClick={() => { setMode("recover"); setError(null); setPass(""); }}>Forgot your passphrase? Use your recovery key</button>
                                {e.canUse && <button type="button" className="text-muted-foreground hover:underline" onClick={() => { setMode("reset"); setError(null); setPass(""); }}>Lost both? Reset your keys</button>}
                            </div>
                        )}
                        {mode === "reset" && <div className="rounded-lg border border-danger/40 bg-danger-soft p-3 text-[13px] text-foreground">Only reset if you lost both your passphrase and your recovery key.</div>}
                        <DialogFooter>
                            {(mode === "recover" || mode === "reset") && <Button type="button" variant="ghost" onClick={() => { setMode("unlock"); setError(null); }} disabled={busy}>Back</Button>}
                            {mode !== "recover" && mode !== "reset" && <Button type="button" variant="ghost" onClick={e.closeDialog} disabled={busy}>Not now</Button>}
                            <Button type="submit" loading={busy} variant={mode === "reset" ? "destructive" : "default"}>
                                {{ setup: "Create keys", unlock: "Unlock", recover: "Unlock and save", reset: "Reset keys", recovery_key: "Done" }[mode]}
                            </Button>
                        </DialogFooter>
                    </form>
                )}
            </DialogContent>
        </Dialog>
    );
}
