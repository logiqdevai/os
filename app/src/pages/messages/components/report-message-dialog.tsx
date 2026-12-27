import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useReportMessage } from "@/features/messaging/hooks/use-messaging-admin";
import type { ReportReason } from "@/features/messaging/interfaces/messaging-admin.interfaces";
import { ReportReasonOptions } from "@/config/constants/dropdowns/messaging/messaging-admin.options";

/**
 * Report a message to the moderators. The reporter stays anonymous to the author.
 * Encrypted message (12 §56): moderators cannot read it, so the reporter may share the decrypted text; the sender's
 * signature goes with it and the server checks that the text is really what the sender wrote.
 * @perm messaging.messages.read · @api POST /messaging/messages/:id/report
 */
export function ReportMessageDialog({ messageId, open, onOpenChange, encrypted, disclosure }: { messageId: string; open: boolean; onOpenChange: (o: boolean) => void; encrypted?: boolean; disclosure?: { body: string; signature: string } }) {
    const [share, setShare] = useState(true);
    const report = useReportMessage();
    const [reason, setReason] = useState<ReportReason>("spam");
    const [details, setDetails] = useState("");
    /** Outcome shown in the dialog (no toast). */
    const [done, setDone] = useState<string | null>(null);
    const submit = () =>
        report.mutate({ id: messageId, reason, details: details.trim() || undefined, ...(disclosure && share && { disclosed_plaintext: disclosure.body, disclosed_signature: disclosure.signature }) }, {
            onSuccess: (r) => setDone(r.duplicate ? "You already reported this message. Moderators will review it." : "Thanks — the moderators will review this message."),
        });
    return (
        <Dialog open={open} onOpenChange={(o) => !report.isPending && onOpenChange(o)}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Report message</DialogTitle>
                    <DialogDescription>Moderators review the message. The author does not see who reported it.</DialogDescription>
                </DialogHeader>
                {done ? (
                    <p role="status" className="text-[13px] text-foreground">{done}</p>
                ) : (
                <div className="space-y-3">
                    <div className="space-y-1.5">
                        <Label>Reason</Label>
                        <Select value={reason} onValueChange={(v) => setReason(v as ReportReason)}>
                            <SelectTrigger aria-label="Reason"><SelectValue /></SelectTrigger>
                            <SelectContent>{ReportReasonOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="report-details">Details (optional)</Label>
                        <Textarea id="report-details" rows={3} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} />
                    </div>
                    {encrypted && (disclosure ? (
                        <label className="flex items-start gap-2 rounded-lg border border-border bg-secondary p-3 text-[13px] text-foreground">
                            <Checkbox checked={share} onCheckedChange={(v) => setShare(v === true)} className="mt-0.5" />
                            <span>Share the text of this encrypted message with the moderators. They can't read it otherwise. The sender's signature proves it is unchanged.</span>
                        </label>
                    ) : (
                        <p className="text-xs text-muted-foreground">This message is encrypted and can't be opened on this device, so the moderators will only see that it was reported.</p>
                    ))}
                </div>
                )}
                <DialogFooter>
                    {done ? (
                        <Button onClick={() => onOpenChange(false)}>Done</Button>
                    ) : (
                        <>
                            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={report.isPending}>Cancel</Button>
                            <Button onClick={submit} loading={report.isPending}>Report</Button>
                        </>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
