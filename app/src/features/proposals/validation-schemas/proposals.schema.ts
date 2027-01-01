import { z } from "zod";

const optionalId = z.string().uuid().nullable().optional();

export const proposalFormSchema = z.object({
    title: z.string().trim().min(1, "Enter a title").max(300),
    company_id: optionalId,
    contact_id: optionalId,
    deal_id: optionalId,
    project_id: optionalId,
    owner_membership_id: optionalId,
    branch_id: z.string().optional(),
    template_id: z.string().optional(),
    currency: z.string().length(3),
    language: z.string().min(2).max(10),
    requires_contract: z.boolean(),
});
export type ProposalFormValues = z.infer<typeof proposalFormSchema>;

export const templateFormSchema = z.object({
    name: z.string().trim().min(1, "Enter a name").max(200),
    description: z.string().max(2000).optional(),
    work_type: z.string().max(60).optional(),
    language: z.string().min(2).max(10),
    default_validity_days: z.number({ message: "Enter a number of days" }).int().min(1, "At least 1 day").max(365),
    payment_terms: z.string().max(4000).optional(),
    is_default: z.boolean(),
});
export type TemplateFormValues = z.infer<typeof templateFormSchema>;

/** The public decision form; its messages come in the proposal's language (`page_labels` of the public proposal). */
export const publicDecisionSchema = (t: { error_name: string; error_email: string }) => z.object({
    signer_name: z.string().trim().min(2, t.error_name).max(200),
    signer_email: z.string().trim().email(t.error_email),
    signer_title: z.string().max(200).optional(),
    terms_accepted: z.boolean(),
    feedback: z.string().max(10000).optional(),
});
export type PublicDecisionFormValues = z.infer<ReturnType<typeof publicDecisionSchema>>;

export const commentTaskFormSchema = z.object({
    title: z.string().trim().min(1, "Enter a title").max(500),
    description: z.string().max(20000),
    priority: z.enum(["URGENT", "HIGH", "MEDIUM", "LOW", "NONE"]),
    due_date: z.string(),
    project_id: z.string().nullable(),
    assignee_ids: z.array(z.string()),
});
export type CommentTaskFormValues = z.infer<typeof commentTaskFormSchema>;

export const proposalNumberFormSchema = z.object({
    number: z.string().trim().min(1, "Enter a number").max(40, "At most 40 characters").regex(/^[A-Za-z0-9][A-Za-z0-9._/-]*$/, "Use letters, digits, \".\", \"_\", \"/\" or \"-\" (e.g. PRO-2027-0001)"),
});
export type ProposalNumberFormValues = z.infer<typeof proposalNumberFormSchema>;
