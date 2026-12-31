import { z } from "zod";

export const signInSchema = z.object({
    email: z.string().trim().email("Enter a valid email address"),
    password: z.string().min(1, "Enter your password"),
});
export type SignInFormValues = z.infer<typeof signInSchema>;

export const signUpSchema = z.object({
    first_name: z.string().trim().min(1, "Enter your first name").max(80),
    last_name: z.string().trim().min(1, "Enter your last name").max(80),
    email: z.string().trim().email("Enter a valid email address"),
    password: z.string().min(8, "Use at least 8 characters").max(128),
    organization_name: z.string().trim().max(120).optional(),
    country: z.string().optional(),
});
export type SignUpFormValues = z.infer<typeof signUpSchema>;

export const forgotPasswordSchema = z.object({ email: z.string().trim().email("Enter a valid email address") });
export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
    .object({
        password: z.string().min(8, "Use at least 8 characters").max(128),
        confirm: z.string(),
    })
    .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords do not match" });
export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;

export const createOrganizationSchema = z
    .object({
        name: z.string().trim().min(2, "Enter at least 2 characters").max(120),
        country: z.string().optional(),
        /** 01 §149 — start from an existing organization. */
        copy: z.boolean(),
        source_id: z.string().optional(),
        categories: z.array(z.string()),
    })
    .refine((v) => !v.copy || !!v.source_id, { path: ["source_id"], message: "Choose the organization to copy from" })
    .refine((v) => !v.copy || v.categories.length > 0, { path: ["categories"], message: "Choose at least one thing to copy" });
export type CreateOrganizationFormValues = z.infer<typeof createOrganizationSchema>;

/** Delete your account (01 §127): at least one reason, "Other" needs text, the email typed again, the password when the account has one. */
export const deleteAccountSchema = z
    .object({
        reasons: z.array(z.string()).min(1, "Pick at least one reason"),
        other_reason: z.string().max(1000, "Keep it under 1000 characters"),
        password: z.string(),
        confirm_email: z.string().min(1, "Type your email address"),
        requires_password: z.boolean(),
        email: z.string(),
    })
    .refine((v) => !v.reasons.includes("OTHER") || !!v.other_reason.trim(), { path: ["other_reason"], message: "Tell us the other reason" })
    .refine((v) => !v.requires_password || !!v.password, { path: ["password"], message: "Enter your password" })
    .refine((v) => v.confirm_email.trim().toLowerCase() === v.email.toLowerCase(), { path: ["confirm_email"], message: "This is not your email address" });
export type DeleteAccountFormValues = z.infer<typeof deleteAccountSchema>;
