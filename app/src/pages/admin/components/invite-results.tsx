import { CheckCircle2, Info, MailCheck } from "lucide-react";
import { CopyField } from "./copy-field";

/** One row of an invitation send result (admin invitations and client portal invitations share this shape). */
export interface InviteSendResult {
    email: string;
    status: "invited" | "already_member" | "already_invited";
    email_sent?: boolean;
    invite_url?: string;
    email_error?: string;
}

/**
 * Per-email outcome of sending invitations. When the email could not be sent (no email connection, provider error)
 * the one-time link is shown with a copy button so it can be shared manually; "email sent" only when it really went out.
 */
export function InviteResults({ results, alreadyMemberText = "is already a member" }: { results: InviteSendResult[]; alreadyMemberText?: string }) {
    return (
        <ul className="space-y-3">
            {results.map((r) => (
                <li key={r.email} className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px]">
                        {r.status === "invited" ? (r.email_sent ? <MailCheck className="size-4 text-success" /> : <CheckCircle2 className="size-4 text-info" />) : <Info className="size-4 text-muted-foreground" />}
                        <span className="min-w-0 break-all font-medium text-foreground">{r.email}</span>
                        <span className="text-muted-foreground">
                            {r.status === "already_member" ? alreadyMemberText : r.status === "already_invited" ? "already has a pending invitation" : r.email_sent ? "email sent" : "email not sent: copy the link and send it yourself"}
                        </span>
                    </div>
                    {r.status === "invited" && !r.email_sent && r.email_error && <p className="pl-6 text-xs text-muted-foreground">{r.email_error}</p>}
                    {r.invite_url && <CopyField value={r.invite_url} label={`invitation link for ${r.email}`} />}
                </li>
            ))}
        </ul>
    );
}
