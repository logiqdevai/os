import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import * as service from "@/features/files/services/files.services";
import type { VaultEntry } from "@/features/files/interfaces/files.interfaces";

export interface RevealedSecret { entry: VaultEntry; secret: string; hideAt: number }

/** Shows the secret with a countdown; it is wiped from memory when the dialog closes or the timer ends. */
export function VaultRevealDialog({ revealed, onClose }: { revealed: RevealedSecret | null; onClose: () => void }) {
    const [visible, setVisible] = useState(true);
    const [left, setLeft] = useState(0);
    const closeRef = useRef(onClose);
    closeRef.current = onClose;
    useEffect(() => {
        if (!revealed) return;
        setVisible(true);
        const tick = () => {
            const s = Math.max(0, Math.ceil((revealed.hideAt - Date.now()) / 1000));
            setLeft(s);
            if (s === 0) closeRef.current();
        };
        tick();
        const t = setInterval(tick, 500);
        return () => clearInterval(t);
    }, [revealed]);
    if (!revealed) return null;
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>{revealed.entry.name}</DialogTitle>
                    <DialogDescription>Hides in {left}s{revealed.entry.username ? ` · user ${revealed.entry.username}` : ""}</DialogDescription>
                </DialogHeader>
                <div className="flex items-center gap-2 rounded-md border border-border bg-secondary p-2">
                    <code className="min-w-0 flex-1 break-all font-mono text-sm text-foreground">{visible ? revealed.secret : "•".repeat(Math.min(24, revealed.secret.length))}</code>
                    <Button size="icon-sm" variant="ghost" aria-label={visible ? "Hide" : "Show"} onClick={() => setVisible((v) => !v)}>{visible ? <EyeOff /> : <Eye />}</Button>
                    <CopyButton size="sm" variant="outline" text={revealed.secret} onCopied={() => service.logVaultCopy(revealed.entry.id).catch(() => undefined)} />
                </div>
                <p className="text-xs text-muted-foreground">Copies are logged. Clear your clipboard after use.</p>
                {revealed.entry.url && <p className="break-all text-xs text-muted-foreground">{revealed.entry.url}</p>}
                <DialogFooter><Button onClick={onClose}>Hide now</Button></DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
