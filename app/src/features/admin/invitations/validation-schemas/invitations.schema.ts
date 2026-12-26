import { z } from "zod";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Most people invited at once (the API limit). */
export const INVITE_MAX_EMAILS = 50;
export const normalizeEmail = (raw: string) => raw.trim().toLowerCase();
/** Inline message for the email list input, or null when the address is valid. */
export const emailError = (email: string) => (EMAIL.test(email) ? null : "Enter a valid email address");

export const inviteFormSchema = z.object({
    emails: z
        .array(z.string().regex(EMAIL, "One of the email addresses is not valid"))
        .min(1, "Add at least one email address")
        .max(INVITE_MAX_EMAILS, `Invite at most ${INVITE_MAX_EMAILS} people at once`),
    type: z.enum(["INTERNAL", "EXTERNAL_COLLABORATOR", "GUEST"]),
    role_id: z.string(),
    branch_id: z.string(),
    team_id: z.string(),
    expires_in_days: z.enum(["3", "7", "14", "30"]),
    valid_until: z.string(),
    message: z.string().trim().max(1000),
});
export type InviteFormValues = z.infer<typeof inviteFormSchema>;
