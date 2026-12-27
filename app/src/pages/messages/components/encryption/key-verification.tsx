import { useEffect, useState } from "react";
import { BadgeCheck, ShieldAlert } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/api-error";
import { fingerprint, safetyCode } from "@/lib/e2ee/crypto";
import type { ChannelEncryptionState } from "@/features/messaging/interfaces/messaging.interfaces";
import { keyTrust, useE2EE, type KeyTrust, type PersonKey } from "./e2ee-context";

/**
 * 12 §56 Safety-code verification. Codes are computed here from the public keys (never taken from the server). A mark
 * ("I compared codes with this person") is signed by my key over their key and fingerprint; when their key changes the
 * mark stops matching and they show "security key changed" until I compare again.
 *
 * @api GET /messaging/encryption/verifications · PUT|DELETE /messaging/encryption/verifications/:userId
 * @perm messaging.encryption.use (mark) · messaging.messages.read (read / remove)
 * @audit messaging.encryption.key_verified · messaging.encryption.key_verification_removed
 */

export interface KeyPerson {
    user_id: string;
    name: string;
    key: PersonKey | null;
}

/** Fingerprint and safety code of public keys, computed locally. */
export function useSafetyCode(key: Pick<PersonKey, "public_agreement_key" | "public_signing_key"> | null | undefined) {
    const [fp, setFp] = useState<string | null>(null);
    const agreement = key?.public_agreement_key;
    const signing = key?.public_signing_key;
    useEffect(() => {
        if (!agreement || !signing) return setFp(null);
        let alive = true;
        void fingerprint(agreement, signing).then((hex) => alive && setFp(hex));
        return () => { alive = false; };
    }, [agreement, signing]);
    return { fingerprint: fp, code: fp ? safetyCode(fp) : null };
}

/** My trust in a person's current key. */
export function usePersonTrust(person: KeyPerson | null) {
    const e2ee = useE2EE();
    const { fingerprint: fp, code } = useSafetyCode(person?.key);
    const mark = person ? e2ee.verificationOf(person.user_id) : undefined;
    const trust: KeyTrust = person?.key && !fp && mark ? "unverified" : keyTrust(mark, person?.key ?? null, fp);
    return { trust, code, fingerprint: fp };
}

export function KeyTrustBadge({ trust }: { trust: KeyTrust }) {
    if (trust === "verified") {
        return <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-success" title="You compared safety codes with this person"><BadgeCheck className="size-3.5" /> Verified</span>;
    }
    if (trust === "changed") {
        return <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-warning" title="Their security key changed since you verified it"><ShieldAlert className="size-3.5" /> Key changed</span>;
    }
    return null;
}

function CodeBlock({ label, code }: { label: string; code: string | null }) {
    return (
        <div className="space-y-1 rounded-md border border-border bg-muted/40 p-3">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="font-mono text-[15px] tracking-wide text-foreground">{code ?? "…"}</div>
        </div>
    );
}

/** Compare my safety code with a person's, then mark them verified (or remove the mark). */
export function VerifyKeyDialog({ person, onClose }: { person: KeyPerson | null; onClose: () => void }) {
    const e2ee = useE2EE();
    const { trust, code } = usePersonTrust(person);
    const mine = useSafetyCode(e2ee.bundle);
    const [busy, setBusy] = useState(false);
    const run = async (fn: () => Promise<void>, done: string) => {
        setBusy(true);
        try {
            await fn();
            toast({ title: done });
            onClose();
        } catch (e) {
            toast({ title: "Could not save", description: getApiErrorMessage(e), variant: "destructive" });
        } finally {
            setBusy(false);
        }
    };
    const locked = e2ee.status !== "ready";
    return (
        <Dialog open={!!person} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Verify {person?.name}</DialogTitle>
                    <DialogDescription>
                        Compare these codes with {person?.name} in person or on a call. If both of you see the same codes, nobody swapped a key and your messages reach only them.
                    </DialogDescription>
                </DialogHeader>
                {trust === "changed" && (
                    <div className="flex gap-2 rounded-md border border-warning/40 bg-warning-soft p-3 text-[13px] text-warning">
                        <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                        <span>{person?.name}'s security key changed since you verified it. This is normal after they reset their keys; compare the new code before you trust it.</span>
                    </div>
                )}
                {person?.key ? (
                    <div className="space-y-2">
                        <CodeBlock label={`${person.name}'s code`} code={code} />
                        <CodeBlock label="Your code" code={mine.code} />
                    </div>
                ) : (
                    <p className="text-[13px] text-muted-foreground">{person?.name} has not set up encryption yet.</p>
                )}
                {locked && person?.key && trust !== "verified" && <p className="text-xs text-muted-foreground">Unlock encryption on this device to mark them as verified.</p>}
                <DialogFooter>
                    {trust !== "unverified" && (
                        <Button variant="ghost" disabled={busy} onClick={() => person && run(() => e2ee.unverifyPerson(person.user_id), "Verification removed")}>Remove verification</Button>
                    )}
                    {person?.key && trust !== "verified" && (
                        locked
                            ? <Button onClick={() => e2ee.openDialog()}>Unlock</Button>
                            : <Button disabled={busy || !code} onClick={() => person.key && run(() => e2ee.verifyPerson(person.user_id, person.key!), `${person.name} is verified`)}>Codes match — mark as verified</Button>
                    )}
                    {trust === "verified" && <Button variant="outline" onClick={onClose}>Close</Button>}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/** One member whose key changed since I verified them (renders nothing otherwise; hooks need one component per member). */
function ChangedMember({ member, onFound }: { member: KeyPerson; onFound: (userId: string, changed: boolean) => void }) {
    const { trust } = usePersonTrust(member);
    const changed = trust === "changed";
    useEffect(() => { onFound(member.user_id, changed); }, [member.user_id, changed, onFound]);
    return null;
}

/** Conversation banner: someone I verified has a new key. */
export function KeyChangedBanner({ state }: { state: ChannelEncryptionState | undefined }) {
    const e2ee = useE2EE();
    const [changed, setChanged] = useState<Set<string>>(new Set());
    const [open, setOpen] = useState<KeyPerson | null>(null);
    const onFound = useState(() => (userId: string, isChanged: boolean) =>
        setChanged((prev) => {
            if (prev.has(userId) === isChanged) return prev;
            const next = new Set(prev);
            if (isChanged) next.add(userId);
            else next.delete(userId);
            return next;
        }),
    )[0];
    const me = e2ee.bundle;
    const people: KeyPerson[] = (state?.members ?? [])
        .filter((m) => !m.external && e2ee.verificationOf(m.user_id) && m.key?.key_id !== me?.id)
        .map((m) => ({ user_id: m.user_id, name: m.name, key: m.key }));
    const shown = people.filter((p) => changed.has(p.user_id));
    return (
        <>
            {people.map((p) => <ChangedMember key={p.user_id} member={p} onFound={onFound} />)}
            {shown.length > 0 && (
                <div className="mx-4 mt-2 flex items-center gap-2 rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-[13px] text-warning">
                    <ShieldAlert className="size-4 shrink-0" />
                    <span className="flex-1">
                        {shown.map((p) => p.name).join(", ")}{shown.length === 1 ? "'s" : "'"} security key changed since you verified {shown.length === 1 ? "it" : "them"}. Compare safety codes again.
                    </span>
                    <Button size="sm" variant="outline" onClick={() => setOpen(shown[0])}>Compare codes</Button>
                </div>
            )}
            <VerifyKeyDialog person={open} onClose={() => setOpen(null)} />
        </>
    );
}
