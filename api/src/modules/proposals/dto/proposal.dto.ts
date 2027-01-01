import { ApiProperty, OmitType, PartialType, ApiSchema } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEmail, IsEnum, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateNested,
} from 'class-validator';
import {
    ProposalApprovalDecision, ProposalCustomerDecision, ProposalDeliveryChannel, ProposalLinkAccessMode, ProposalLostReason, ProposalPaymentTrigger, ProposalSectionType, TaskPriority,
} from 'generated/prisma';
import { z } from 'zod';

const FREQUENCIES = ['monthly', 'quarterly', 'annual', 'custom'] as const;

// --- Content -----------------------------------------------------------------------------------

export class ProposalSectionInputDto {
    @ApiProperty({ required: false, description: 'ID of an existing section, to keep it (and its comments). Omit for a new section.' })
    @IsOptional() @IsUUID()
    id?: string;

    @ApiProperty({ enum: ProposalSectionType, description: 'Kind of section, e.g. `EXECUTIVE_SUMMARY`, `SCOPE`, `PRICING` or `CUSTOM`.' })
    @IsEnum(ProposalSectionType)
    type: ProposalSectionType;

    @ApiProperty({ example: 'Executive summary', description: 'Section heading.' })
    @IsString() @MinLength(1) @MaxLength(200)
    title: string;

    @ApiProperty({ required: false, description: 'Markdown body. `{{variables}}` such as `{{customer.name}}` are filled when the version is sent or rendered.' })
    @IsOptional() @IsString() @MaxLength(100000)
    body?: string | null;

    @ApiProperty({ required: false, description: 'Internal sections are never shown to the customer or in the PDF (default `false`).' })
    @IsOptional() @IsBoolean()
    is_internal?: boolean;

    @ApiProperty({ required: false, description: 'Marks content drafted by AI.' })
    @IsOptional() @IsBoolean()
    is_ai_generated?: boolean;
}

export class ProposalLineItemInputDto {
    @ApiProperty({ required: false, description: 'Product from the finance catalog this line is based on.' })
    @IsOptional() @IsUUID()
    product_id?: string | null;

    @ApiProperty({ required: false, example: 'Design', description: 'Group heading the line is shown under.' })
    @IsOptional() @IsString() @MaxLength(120)
    group_name?: string | null;

    @ApiProperty({ example: 'Marketing website redesign', description: 'Line name.' })
    @IsString() @MinLength(1) @MaxLength(300)
    name: string;

    @ApiProperty({ required: false, description: 'Line details.' })
    @IsOptional() @IsString() @MaxLength(4000)
    description?: string | null;

    @ApiProperty({ example: 1, description: 'Quantity (up to 3 decimals).' })
    @Type(() => Number) @IsNumber({ maxDecimalPlaces: 3 }) @Min(0) @Max(1_000_000)
    quantity: number;

    @ApiProperty({ required: false, example: 'project', description: 'Unit, e.g. `hour`, `month` or `project`.' })
    @IsOptional() @IsString() @MaxLength(40)
    unit?: string | null;

    @ApiProperty({ example: 24000, description: 'Price per unit before discount and tax, in the proposal currency.' })
    @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1_000_000_000)
    unit_price: number;

    @ApiProperty({ required: false, description: 'Discount in percent. Takes precedence over `discount_amount`.' })
    @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100)
    discount_percent?: number | null;

    @ApiProperty({ required: false, description: 'Fixed discount amount for the line.' })
    @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0)
    discount_amount?: number | null;

    @ApiProperty({ required: false, example: 24, description: 'Tax rate in percent.' })
    @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100)
    tax_percent?: number | null;

    @ApiProperty({ required: false, description: 'Recurring charge (counted in the recurring totals).' })
    @IsOptional() @IsBoolean()
    is_recurring?: boolean;

    @ApiProperty({ required: false, enum: FREQUENCIES, description: 'How often a recurring line is billed.' })
    @IsOptional() @IsIn(FREQUENCIES)
    billing_frequency?: (typeof FREQUENCIES)[number] | null;

    @ApiProperty({ required: false, description: 'Optional item the customer can select on the proposal link. Counted in the totals only when selected.' })
    @IsOptional() @IsBoolean()
    is_optional?: boolean;
}

export class ProposalPaymentInputDto {
    @ApiProperty({ example: 'Deposit', description: 'Name of the payment.' })
    @IsString() @MinLength(1) @MaxLength(200)
    name: string;

    @ApiProperty({ enum: ProposalPaymentTrigger, description: 'When the payment is due: on acceptance, signature, a date, a milestone, delivery, or recurring.' })
    @IsEnum(ProposalPaymentTrigger)
    trigger: ProposalPaymentTrigger;

    @ApiProperty({ required: false, example: 50, description: 'Share of the gross total in percent. Send either `percentage` or `amount`, not both.' })
    @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100)
    percentage?: number | null;

    @ApiProperty({ required: false, description: 'Fixed amount. Send either `percentage` or `amount`, not both.' })
    @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0)
    amount?: number | null;

    @ApiProperty({ required: false, description: 'Due date for `ON_DATE` payments (ISO 8601).' })
    @IsOptional() @IsDateString()
    due_date?: string | null;

    @ApiProperty({ required: false, description: 'Milestone for `ON_MILESTONE` payments.' })
    @IsOptional() @IsString() @MaxLength(200)
    milestone_name?: string | null;

    @ApiProperty({ required: false, enum: FREQUENCIES, description: 'Frequency for `RECURRING` payments.' })
    @IsOptional() @IsIn(FREQUENCIES)
    frequency?: string | null;
}

/** Replace the content of a DRAFT version. Every part is optional; a part that is sent replaces the stored one. */
export class SaveProposalContentDto {
    @ApiProperty({ required: false, type: [ProposalSectionInputDto], description: 'Complete ordered list of sections. Replaces the stored sections.' })
    @IsOptional() @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => ProposalSectionInputDto)
    sections?: ProposalSectionInputDto[];

    @ApiProperty({ required: false, type: [ProposalLineItemInputDto], description: 'Complete ordered list of line items. Replaces the stored items; amounts and totals are computed by the server.' })
    @IsOptional() @IsArray() @ArrayMaxSize(300) @ValidateNested({ each: true }) @Type(() => ProposalLineItemInputDto)
    line_items?: ProposalLineItemInputDto[];

    @ApiProperty({ required: false, type: [ProposalPaymentInputDto], description: 'Complete payment schedule. Replaces the stored one.' })
    @IsOptional() @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => ProposalPaymentInputDto)
    payment_schedule?: ProposalPaymentInputDto[];

    @ApiProperty({ required: false, example: 'Net 14', description: 'Payment terms text.' })
    @IsOptional() @IsString() @MaxLength(4000)
    payment_terms?: string | null;

    @ApiProperty({ required: false, example: 30, description: 'Days the proposal stays valid after sending (1–365).' })
    @IsOptional() @IsInt() @Min(1) @Max(365)
    validity_days?: number | null;

    @ApiProperty({ required: false, description: 'What changed in this version.' })
    @IsOptional() @IsString() @MaxLength(500)
    change_summary?: string | null;
}

// --- Proposal record -----------------------------------------------------------------------------

export class CreateProposalDto {
    @ApiProperty({ example: 'Acme Rebrand phase 2', description: 'Proposal title.' })
    @IsString() @MinLength(1) @MaxLength(300)
    title: string;

    @ApiProperty({ required: false, example: 'EUR', description: "ISO 4217 code. Defaults to the deal's currency, then the company's, then `EUR`." })
    @IsOptional() @IsString() @MinLength(3) @MaxLength(3)
    currency?: string;

    @ApiProperty({ required: false, example: 'en', description: 'Language of the proposal; sets the document wording and the starter sections.' })
    @IsOptional() @IsString() @MaxLength(10)
    language?: string;

    @ApiProperty({ required: false, description: "Customer company (CRM). Defaults to the deal's company." })
    @IsOptional() @IsUUID()
    company_id?: string | null;

    @ApiProperty({ required: false, description: 'CRM contact the proposal is addressed to; the default email recipient and customer signatory.' })
    @IsOptional() @IsUUID()
    contact_id?: string | null;

    @ApiProperty({ required: false, description: 'CRM deal the proposal belongs to.' })
    @IsOptional() @IsUUID()
    deal_id?: string | null;

    @ApiProperty({ required: false, description: 'Related project.' })
    @IsOptional() @IsUUID()
    project_id?: string | null;

    @ApiProperty({ required: false, description: 'Owner. Defaults to you; assigning someone else needs update permission.' })
    @IsOptional() @IsUUID()
    owner_membership_id?: string | null;

    @ApiProperty({ required: false, description: 'Branch the proposal belongs to (affects visibility and the mail sender).' })
    @IsOptional() @IsUUID()
    branch_id?: string | null;

    @ApiProperty({ required: false, description: 'Proposal template to copy sections, default line items, payment schedule and terms from.' })
    @IsOptional() @IsUUID()
    template_id?: string | null;

    @ApiProperty({ required: false, description: 'Whether a contract follows acceptance. Available to approval rules as a condition.' })
    @IsOptional() @IsBoolean()
    requires_contract?: boolean;

    @ApiProperty({ required: false, description: 'Initial content of the first version. Overrides the template or the starter sections.' })
    @IsOptional() @ValidateNested() @Type(() => SaveProposalContentDto)
    content?: SaveProposalContentDto;

    @ApiProperty({
        required: false,
        description: 'With deal_id: copy the deal line items into the first version (default when content.line_items is not sent). '
            + 'false keeps the template or empty pricing. Needs crm.deals.read on the deal and crm.financials.read, and the proposal currency must match the deal; '
            + 'when left out and those do not hold, nothing is copied, when true the request fails.',
    })
    @IsOptional() @IsBoolean()
    copy_deal_line_items?: boolean;
}

/**
 * Header fields only. Content has its own endpoint per version (`PUT /proposals/:id/versions/:versionId/content`) and the
 * template only seeds the first version at creation, so `content`, `template_id` and `copy_deal_line_items` are not part of it.
 */
/** Proposal numbers people type: letters, digits and . _ / - (e.g. PRO-2027-0001). */
export const PROPOSAL_NUMBER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;

export class UpdateProposalDto extends PartialType(OmitType(CreateProposalDto, ['copy_deal_line_items', 'content', 'template_id'] as const)) {
    @ApiProperty({ required: false, example: 'PRO-2027-0042', description: 'Proposal number (1–40 characters: letters, digits, `.`, `_`, `/`, `-`). Must be unique in the organization. Can be changed in any status.' })
    @IsOptional() @IsString() @MinLength(1) @MaxLength(40) @Matches(PROPOSAL_NUMBER_PATTERN, { message: 'Use letters, digits, ".", "_", "/" or "-" (e.g. PRO-2027-0001)' })
    number?: string;

    @ApiProperty({ required: false, example: '2027-01-31', description: 'Date until which the customer can accept (ISO 8601).' })
    @IsOptional() @IsDateString()
    valid_until?: string | null;

    @ApiProperty({ required: false, type: [Number], example: [7, 2], description: 'Days before `valid_until` on which the customer gets a reminder email (up to 5 values, 1–90).' })
    @IsOptional() @IsArray() @ArrayMaxSize(5) @IsInt({ each: true }) @Min(1, { each: true }) @Max(90, { each: true })
    reminder_days?: number[];

    @ApiProperty({ required: false, enum: ProposalLinkAccessMode, description: '`ANYONE_WITH_LINK`, or `EMAIL_VERIFIED` to require a one-time email code before the customer sees the proposal.' })
    @IsOptional() @IsEnum(ProposalLinkAccessMode)
    link_access_mode?: ProposalLinkAccessMode;
}

@ApiSchema({ name: 'ProposalCreateVersionDto' })
export class CreateVersionDto {
    @ApiProperty({ required: false, description: 'Version to copy, to restore an older one. Defaults to the current version.' })
    @IsOptional() @IsUUID()
    from_version_id?: string;

    @ApiProperty({ required: false, description: 'What this version changes.' })
    @IsOptional() @IsString() @MaxLength(500)
    change_summary?: string;
}

export class MarkLostDto {
    @ApiProperty({ enum: ProposalLostReason, description: 'Why the deal was lost: `PRICE`, `SCOPE`, `TIMING`, `COMPETITOR`, `NO_DECISION` or `OTHER`.' })
    @IsEnum(ProposalLostReason)
    lost_reason: ProposalLostReason;

    @ApiProperty({ required: false, description: 'Details, kept in the activity trail.' })
    @IsOptional() @IsString() @MaxLength(2000)
    note?: string;
}

// --- Review & approval ---------------------------------------------------------------------------

export class SubmitForReviewDto {
    @ApiProperty({ required: false, type: [String], description: 'Extra approvers (membership IDs), added as one step after the rule steps.' })
    @IsOptional() @IsArray() @ArrayMaxSize(10) @IsUUID('all', { each: true })
    approver_membership_ids?: string[];

    @ApiProperty({ required: false, description: 'Note for the approvers, added as an internal comment.' })
    @IsOptional() @IsString() @MaxLength(2000)
    note?: string;

    @ApiProperty({ required: false, description: 'When the approval is due (ISO 8601).' })
    @IsOptional() @IsDateString()
    due_at?: string;
}

@ApiSchema({ name: 'ProposalApprovalDecisionDto' })
export class ApprovalDecisionDto {
    @ApiProperty({ enum: [ProposalApprovalDecision.APPROVED, ProposalApprovalDecision.REJECTED, ProposalApprovalDecision.CHANGES_REQUESTED], description: 'Your decision. `REJECTED` and `CHANGES_REQUESTED` return the version to draft.' })
    @IsIn([ProposalApprovalDecision.APPROVED, ProposalApprovalDecision.REJECTED, ProposalApprovalDecision.CHANGES_REQUESTED])
    decision: ProposalApprovalDecision;

    @ApiProperty({ required: false, description: 'Explanation. Required unless you approve.' })
    @IsOptional() @IsString() @MaxLength(4000)
    comment?: string;
}

// --- Send --------------------------------------------------------------------------------------

export class SendProposalDto {
    @ApiProperty({ required: false, description: 'Version to send. Defaults to the current version.' })
    @IsOptional() @IsUUID()
    version_id?: string;

    @ApiProperty({ enum: ProposalDeliveryChannel, isArray: true, example: ['EMAIL', 'LINK'], description: 'How to deliver: `EMAIL`, `LINK`, `PDF` and/or `CUSTOMER_PORTAL`.' })
    @IsArray() @ArrayMaxSize(4) @IsEnum(ProposalDeliveryChannel, { each: true })
    channels: ProposalDeliveryChannel[];

    @ApiProperty({ required: false, type: [String], description: 'CRM contacts to email. Defaults to the proposal contact.' })
    @IsOptional() @IsArray() @ArrayMaxSize(20) @IsUUID('all', { each: true })
    recipient_contact_ids?: string[];

    @ApiProperty({ required: false, type: [String], description: 'Additional email addresses.' })
    @IsOptional() @IsArray() @ArrayMaxSize(20) @IsEmail({}, { each: true })
    extra_emails?: string[];

    @ApiProperty({ required: false, description: 'Email subject. Defaults to "Proposal <number>: <title>".' })
    @IsOptional() @IsString() @MaxLength(300)
    subject?: string;

    @ApiProperty({ required: false, description: 'Message in the email body.' })
    @IsOptional() @IsString() @MaxLength(10000)
    message?: string;

    @ApiProperty({ required: false, description: 'Validity date (ISO 8601), not in the past. Defaults to today plus the validity days of the version.' })
    @IsOptional() @IsDateString()
    valid_until?: string;

    @ApiProperty({ required: false, type: [Number], example: [7, 2], description: 'Days before `valid_until` on which the customer gets a reminder email.' })
    @IsOptional() @IsArray() @ArrayMaxSize(5) @IsInt({ each: true }) @Min(1, { each: true }) @Max(90, { each: true })
    reminder_days?: number[];

    @ApiProperty({ required: false, enum: ProposalLinkAccessMode, description: '`ANYONE_WITH_LINK`, or `EMAIL_VERIFIED` to require a one-time email code.' })
    @IsOptional() @IsEnum(ProposalLinkAccessMode)
    link_access_mode?: ProposalLinkAccessMode;
}

// --- Comments & conversion -----------------------------------------------------------------------

/** Create a task from a review comment (POST /proposals/:id/comments/:commentId/task). Title defaults to the comment text. */
export const CreateTaskFromCommentSchema = z.object({
    title: z.string().trim().min(1).max(500).optional().describe("Task title. Defaults to the comment's first line."),
    description: z.string().max(20000).optional().describe('Task description. Defaults to the comment text with a reference to the proposal.'),
    project_id: z.string().uuid().optional().describe("Project of the task. Defaults to the proposal's project."),
    team_id: z.string().uuid().optional().describe('Team the task belongs to.'),
    assignee_ids: z.array(z.string().uuid()).max(20).optional().describe('Membership IDs of the assignees.'),
    priority: z.nativeEnum(TaskPriority).optional().describe('Task priority.'),
    due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().meta({ description: 'Due date (YYYY-MM-DD).', example: '2027-01-15' }),
});
export type CreateTaskFromCommentDto = z.infer<typeof CreateTaskFromCommentSchema>;

export class CreateProposalCommentDto {
    @ApiProperty({ description: 'Comment text.' })
    @IsString() @MinLength(1) @MaxLength(10000)
    body: string;

    @ApiProperty({ required: false, description: 'Version the comment is on. Defaults to the current version.' })
    @IsOptional() @IsUUID()
    version_id?: string;

    @ApiProperty({ required: false, description: 'Section the comment is about.' })
    @IsOptional() @IsUUID()
    section_id?: string;

    @ApiProperty({ required: false, description: 'Comment this one replies to.' })
    @IsOptional() @IsUUID()
    parent_comment_id?: string;

    @ApiProperty({ required: false, default: true, description: 'Internal comments are never shown to the customer (default `true`).' })
    @IsOptional() @IsBoolean()
    is_internal?: boolean;
}

/** PATCH a comment: resolve / reopen any visible comment, or edit the text of your own staff comment. */
@ApiSchema({ name: 'ProposalUpdateCommentDto' })
export class UpdateProposalCommentDto {
    @ApiProperty({ required: false, description: '`true` resolves the comment; `false` reopens it.' })
    @IsOptional() @IsBoolean()
    resolved?: boolean;

    @ApiProperty({ required: false, description: 'New text. Only the staff author can change a comment; customer comments cannot be edited.' })
    @IsOptional() @IsString() @MinLength(1) @MaxLength(10000)
    body?: string;
}

export class ConvertProposalDto {
    @ApiProperty({ required: false, description: 'Contract template for the draft contract. Without it the customer-visible proposal sections become the contract text.' })
    @IsOptional() @IsUUID()
    contract_template_id?: string;

    @ApiProperty({ required: false, description: 'Contract type of the new contract.' })
    @IsOptional() @IsUUID()
    contract_type_id?: string;

    @ApiProperty({ required: false, description: 'Contract title. Defaults to the proposal title.' })
    @IsOptional() @IsString() @MaxLength(300)
    contract_title?: string;
}

// --- Public customer actions ---------------------------------------------------------------------

export class PublicSelectionDto {
    @ApiProperty({ type: [String], description: 'IDs of the optional line items to include in the quote.' })
    @IsArray() @ArrayMaxSize(300) @IsUUID('all', { each: true })
    selected_optional_item_ids: string[];
}

export class PublicDecisionDto {
    @ApiProperty({ enum: ProposalCustomerDecision, description: '`ACCEPTED`, `REJECTED` or `CHANGES_REQUESTED`.' })
    @IsEnum(ProposalCustomerDecision)
    decision: ProposalCustomerDecision;

    @ApiProperty({ example: 'Lena Kovac', description: 'Full name of the person deciding; for acceptance it is the typed-name signature.' })
    @IsString() @MinLength(2) @MaxLength(200)
    signer_name: string;

    @ApiProperty({ example: 'lena@acme.example', description: 'Email of the person deciding.' })
    @IsEmail()
    signer_email: string;

    @ApiProperty({ required: false, description: 'Job title of the person deciding.' })
    @IsOptional() @IsString() @MaxLength(200)
    signer_title?: string;

    @ApiProperty({ required: false, description: 'Must be `true` to accept.' })
    @IsOptional() @IsBoolean()
    terms_accepted?: boolean;

    @ApiProperty({ required: false, description: 'Required for `REJECTED` and `CHANGES_REQUESTED`: what to change or why you decline.' })
    @IsOptional() @IsString() @MaxLength(10000)
    feedback?: string;

    @ApiProperty({ required: false, type: [String], description: 'Optional line items to include when accepting.' })
    @IsOptional() @IsArray() @ArrayMaxSize(300) @IsUUID('all', { each: true })
    selected_optional_item_ids?: string[];

    @ApiProperty({ required: false, enum: ['TYPED', 'DRAWN'], description: 'How the customer signs an acceptance: `TYPED` (the typed `signer_name`, default) or `DRAWN` (a drawn image in `signature_data_url`).' })
    @IsOptional() @IsIn(['TYPED', 'DRAWN'])
    signature_type?: 'TYPED' | 'DRAWN';

    @ApiProperty({ required: false, description: 'PNG data URL of the drawn signature (`data:image/png;base64,...`). Required with `signature_type: DRAWN`; stored with the acceptance record.' })
    @IsOptional() @IsString() @MaxLength(400_000)
    signature_data_url?: string;
}

export class PublicCommentDto {
    @ApiProperty({ description: 'Comment or question.' })
    @IsString() @MinLength(1) @MaxLength(5000)
    body: string;

    @ApiProperty({ description: 'Your name.', example: 'Lena Kovac' })
    @IsString() @MinLength(2) @MaxLength(200)
    author_name: string;

    @ApiProperty({ required: false, description: 'Your email, shown to the team with your comment.', example: 'lena@acme.com' })
    @IsOptional() @IsEmail() @MaxLength(320)
    author_email?: string;

    @ApiProperty({ required: false, description: 'Section of the proposal the comment is about.' })
    @IsOptional() @IsUUID()
    section_id?: string;
}

export class PublicEngagementSectionDto {
    @ApiProperty({ description: 'Section ID.' })
    @IsUUID()
    id: string;

    @ApiProperty({ description: 'Seconds the section was on screen since the last beacon (0–120).' })
    @IsInt() @Min(0) @Max(120)
    seconds: number;
}

/** Beacon from the public page: deltas since the previous beacon (capped). */
export class PublicEngagementDto {
    @ApiProperty({ description: 'Seconds the page was visible since the last beacon (0–120).' })
    @IsInt() @Min(0) @Max(120)
    seconds: number;

    @ApiProperty({ type: [PublicEngagementSectionDto], required: false, description: 'Reading time per section.' })
    @IsOptional() @IsArray() @ArrayMaxSize(60) @ValidateNested({ each: true }) @Type(() => PublicEngagementSectionDto)
    sections?: PublicEngagementSectionDto[];

    @ApiProperty({ required: false, description: 'Random ID of this browser tab session, used to group beacons into one view.' })
    @IsOptional() @IsString() @MaxLength(64)
    session_id?: string;
}

export class PublicVerifyDto {
    @ApiProperty({ example: '123456', description: 'The code from the email.' })
    @IsString() @MinLength(4) @MaxLength(10)
    code: string;
}

export class PublicSendCodeDto {
    @ApiProperty({ example: 'lena@acme.example', description: 'Your email address. It must be the proposal contact or a recipient.' })
    @IsEmail()
    email: string;
}

// --- Zod twins for MCP tools (same rules as the DTOs) --------------------------------------------

const money = z.number().min(0);
export const SectionSchema = z.object({
    id: z.string().uuid().optional(),
    type: z.nativeEnum(ProposalSectionType),
    title: z.string().min(1).max(200),
    body: z.string().max(100000).nullish(),
    is_internal: z.boolean().optional(),
    is_ai_generated: z.boolean().optional(),
});
export const LineItemSchema = z.object({
    product_id: z.string().uuid().nullish(),
    group_name: z.string().max(120).nullish(),
    name: z.string().min(1).max(300),
    description: z.string().max(4000).nullish(),
    quantity: money.max(1_000_000),
    unit: z.string().max(40).nullish(),
    unit_price: money,
    discount_percent: z.number().min(0).max(100).nullish(),
    discount_amount: money.nullish(),
    tax_percent: z.number().min(0).max(100).nullish(),
    is_recurring: z.boolean().optional(),
    billing_frequency: z.enum(FREQUENCIES).nullish(),
    is_optional: z.boolean().optional(),
});
export const PaymentSchema = z.object({
    name: z.string().min(1).max(200),
    trigger: z.nativeEnum(ProposalPaymentTrigger),
    percentage: z.number().min(0).max(100).nullish(),
    amount: money.nullish(),
    due_date: z.string().nullish(),
    milestone_name: z.string().max(200).nullish(),
    frequency: z.string().nullish(),
});
export const ContentSchema = z.object({
    sections: z.array(SectionSchema).max(100).optional(),
    line_items: z.array(LineItemSchema).max(300).optional(),
    payment_schedule: z.array(PaymentSchema).max(50).optional(),
    payment_terms: z.string().max(4000).nullish(),
    validity_days: z.number().int().min(1).max(365).nullish(),
    change_summary: z.string().max(500).nullish(),
});
export const CreateProposalSchema = z.object({
    title: z.string().min(1).max(300),
    currency: z.string().length(3).optional(),
    language: z.string().max(10).optional(),
    company_id: z.string().uuid().nullish(),
    contact_id: z.string().uuid().nullish(),
    deal_id: z.string().uuid().nullish(),
    project_id: z.string().uuid().nullish(),
    owner_membership_id: z.string().uuid().nullish(),
    branch_id: z.string().uuid().nullish(),
    template_id: z.string().uuid().nullish(),
    requires_contract: z.boolean().optional(),
    content: ContentSchema.optional(),
    copy_deal_line_items: z.boolean().optional()
        .describe('With deal_id: copy the deal line items (default when content.line_items is not given). false = keep template or empty pricing. true fails when the caller cannot read the deal financials or the currency differs from the deal.'),
});
export const SendProposalSchema = z.object({
    version_id: z.string().uuid().optional(),
    channels: z.array(z.nativeEnum(ProposalDeliveryChannel)).min(1).max(4),
    recipient_contact_ids: z.array(z.string().uuid()).max(20).optional(),
    extra_emails: z.array(z.string().email()).max(20).optional(),
    subject: z.string().max(300).optional(),
    message: z.string().max(10000).optional(),
    valid_until: z.string().optional(),
    reminder_days: z.array(z.number().int().min(1).max(90)).max(5).optional(),
    link_access_mode: z.nativeEnum(ProposalLinkAccessMode).optional(),
});
const isoDate = z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Must be an ISO 8601 date');
/** Twin of UpdateProposalDto: header fields only. */
export const UpdateProposalSchema = CreateProposalSchema.omit({ copy_deal_line_items: true, content: true, template_id: true }).partial().extend({
    number: z.string().trim().min(1).max(40).regex(PROPOSAL_NUMBER_PATTERN).optional().describe('Proposal number, unique in the organization (letters, digits, . _ / -). Can be changed in any status.'),
    valid_until: isoDate.nullish().describe('Date until which the customer can accept (ISO 8601).'),
    reminder_days: z.array(z.number().int().min(1).max(90)).max(5).optional().describe('Days before valid_until on which the customer gets a reminder email.'),
    link_access_mode: z.nativeEnum(ProposalLinkAccessMode).optional().describe('`ANYONE_WITH_LINK`, or `EMAIL_VERIFIED` to require a one-time email code.'),
});
/** Twin of CreateProposalCommentDto. */
export const CreateProposalCommentSchema = z.object({
    body: z.string().min(1).max(10000).describe('Comment text.'),
    version_id: z.string().uuid().optional().describe('Version the comment is on. Defaults to the current version.'),
    section_id: z.string().uuid().optional().describe('Section the comment is about.'),
    parent_comment_id: z.string().uuid().optional().describe('Comment this one replies to.'),
    is_internal: z.boolean().optional().describe('Internal comments are never shown to the customer (default `true`). `false` replies to the customer and needs proposals.proposals.update.'),
});
/** Twin of ResolveCommentDto. */
export const ResolveCommentSchema = z.object({ resolved: z.boolean().describe('`true` resolves the comment; `false` reopens it.') });
/** Twin of UpdateProposalCommentDto's `body` (MCP proposals_comments_update). */
export const EditCommentSchema = z.object({ body: z.string().min(1).max(10000).describe('New text of your own comment. Customer comments and other people\'s comments cannot be edited.') });
