export type InvitationStatus = "PENDING" | "ACCEPTED" | "EXPIRED" | "CANCELLED" | "REJECTED";

/** One row of an invitation send result (admin invitations and client portal invitations share this shape). */
export interface InviteSendResult {
    email: string;
    status: "invited" | "already_member" | "already_invited";
    email_sent?: boolean;
    invite_url?: string;
    email_error?: string;
}
