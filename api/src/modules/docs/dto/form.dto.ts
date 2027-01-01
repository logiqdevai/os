import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsDateString, IsEnum, IsObject, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { CustomFormFieldType, CustomFormKind, CustomFormStatus, FormAssignmentTargetType, FormSubmissionStatus } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish } from '@/shared/utils/pagination/pagination.utils';

/**
 * Layout entries of fields_schema: they carry no answer and are never validated, summarised or exported.
 * SECTION = heading, PAGE_BREAK = step break (multi-step forms: what follows is the next step), DIVIDER = separator line.
 */
export const LAYOUT_FIELD_TYPES: CustomFormFieldType[] = [CustomFormFieldType.SECTION, CustomFormFieldType.PAGE_BREAK, CustomFormFieldType.DIVIDER];
export const isQuestionField = (f: { type: CustomFormFieldType }) => !LAYOUT_FIELD_TYPES.includes(f.type);

/** One field of CustomForm.fields_schema (schema.prisma comment on CustomForm). */
export const FormFieldSchema = z.object({
    key: z.string().regex(/^[a-z][a-z0-9_]{0,59}$/, 'key must be snake_case'),
    type: z.nativeEnum(CustomFormFieldType),
    label: z.string().min(1).max(300),
    description: z.string().max(1000).optional(),
    required: z.boolean().default(false),
    /** Hidden questions are kept in the builder but not shown to respondents, and are not required or stored. */
    visible: z.boolean().default(true),
    options: z.array(z.object({ value: z.string().min(1).max(120), label: z.string().min(1).max(200) })).max(50).optional(),
    scale: z.object({ min: z.number().int().min(0).max(10), max: z.number().int().min(1).max(10), min_label: z.string().max(60).optional(), max_label: z.string().max(60).optional() }).optional(),
    accept: z.array(z.string()).optional(),
    max_files: z.number().int().min(1).max(20).optional(),
});
export const FieldsSchema = z.array(FormFieldSchema).max(100).superRefine((fields, ctx) => {
    const seen = new Set<string>();
    fields.forEach((f, i) => {
        if (seen.has(f.key)) ctx.addIssue({ code: 'custom', path: [i, 'key'], message: `Duplicate field key ${f.key}` });
        seen.add(f.key);
        if ((f.type === 'SINGLE_CHOICE' || f.type === 'MULTI_CHOICE') && !f.options?.length) ctx.addIssue({ code: 'custom', path: [i, 'options'], message: `${f.label}: add at least one option` });
        if (f.type === 'SCALE' && f.scale && f.scale.min >= f.scale.max) ctx.addIssue({ code: 'custom', path: [i, 'scale'], message: `${f.label}: scale min must be below max` });
    });
});
export type FormField = z.infer<typeof FormFieldSchema>;

export class CreateFormDto {
    @ApiProperty({ example: 'Equipment request', description: 'Form name (1 to 160 characters). The slug is generated from it on create.' })
    @IsString()
    @MinLength(1)
    @MaxLength(160)
    name: string;

    @ApiProperty({ required: false, description: 'Introduction shown to respondents above the questions (up to 2,000 characters).' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    description?: string;

    @ApiProperty({ enum: CustomFormKind, required: false, description: 'What the form is for, used for filtering. `CUSTOM` for anything else.' })
    @IsOptional()
    @IsEnum(CustomFormKind)
    kind?: CustomFormKind;

    @ApiProperty({ required: false, description: 'ID of the Docs space the form belongs to (UUID).' })
    @IsOptional()
    @IsUUID()
    space_id?: string;

    @ApiProperty({ required: false, description: 'Up to 100 fields, in display order. Each field: `key` (unique snake_case, used as the answer key), `type`, `label`, optional `description`, `required` (default `false`), `visible` (default `true`; hidden fields are not shown or stored), `options` (`[{ value, label }]`, required for `SINGLE_CHOICE` and `MULTI_CHOICE`), `scale` (`{ min, max, min_label, max_label }` for `SCALE`), `accept` and `max_files` (for `FILE_UPLOAD`). Layout types carry no answer: `SECTION` (heading), `PAGE_BREAK` (starts the next step; its label is the step title) and `DIVIDER`.', example: [{ key: 'laptop_model', type: 'SINGLE_CHOICE', label: 'Laptop model', required: true, options: [{ value: 'mbp14', label: 'MacBook Pro 14' }, { value: 'xps13', label: 'Dell XPS 13' }] }, { key: 'reason', type: 'LONG_TEXT', label: 'Why do you need it?' }] })
    @IsOptional()
    @IsArray()
    fields_schema?: unknown[];

    @ApiProperty({ required: false, description: 'Anonymous forms never store who responded, and their responses need `docs.forms.anonymous_responses.read` to view. A published anonymous form is also available on the public link. Locked after the first response.' })
    @IsOptional()
    @IsBoolean()
    is_anonymous?: boolean;

    @ApiProperty({ required: false, description: 'Let a member respond more than once. When `false`, a second response answers `409` `form_already_submitted` (named forms only).' })
    @IsOptional()
    @IsBoolean()
    allow_multiple_submissions?: boolean;

    @ApiProperty({ required: false, description: 'New responses start as `UNDER_REVIEW` instead of `SUBMITTED`, to be reviewed.' })
    @IsOptional()
    @IsBoolean()
    requires_review?: boolean;

    @ApiProperty({ required: false, type: [String], description: 'Membership IDs allowed to review responses (UUIDs). When empty, anyone with review permission can review.' })
    @IsOptional()
    @IsArray()
    @IsUUID('all', { each: true })
    reviewer_membership_ids?: string[];

    @ApiProperty({ required: false, description: 'Message shown to respondents after they submit (up to 1,000 characters).' })
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    confirmation_message?: string;

    @ApiProperty({ required: false, example: '2027-01-10T08:00:00Z', description: 'The form accepts responses from this time (ISO 8601 date-time).' })
    @IsOptional()
    @IsDateString()
    opens_at?: string;

    @ApiProperty({ required: false, example: '2027-01-31T17:00:00Z', description: 'The form stops accepting responses at this time (ISO 8601 date-time).' })
    @IsOptional()
    @IsDateString()
    closes_at?: string;
}

export class UpdateFormDto extends PartialType(CreateFormDto) { }

export class PublishFormDto {
    @ApiProperty({ required: false, description: 'Note stored on the new version (up to 500 characters).' })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    change_summary?: string;
}

export class CreateAssignmentDto {
    @ApiProperty({ enum: FormAssignmentTargetType, description: 'Who to assign the form to: one member (`MEMBERSHIP`), a `TEAM`, a `DEPARTMENT`, a `BRANCH` or every active member (`ORGANIZATION`).' })
    @IsEnum(FormAssignmentTargetType)
    target_type: FormAssignmentTargetType;

    @ApiProperty({ required: false, description: 'ID of the member, team, department or branch (UUID). Required unless `target_type` is `ORGANIZATION`.' })
    @IsOptional()
    @IsUUID()
    target_id?: string;

    @ApiProperty({ required: false, example: '2027-01-20T17:00:00Z', description: 'When the recipients should respond by (ISO 8601 date-time).' })
    @IsOptional()
    @IsDateString()
    due_at?: string;

    @ApiProperty({ required: false, description: 'Message shown to recipients with the assignment (up to 1,000 characters).' })
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    message?: string;
}

export class SubmitFormDto {
    @ApiProperty({ description: 'Answers keyed by field `key`. Values by field type: text, email, date (`YYYY-MM-DD`) and signature as strings; number and scale as numbers; checkbox as a boolean; single choice as an option `value`; multi choice and file upload as arrays (option values or document IDs). Maximum 64 KB.', example: { laptop_model: 'mbp14', reason: 'My current laptop is five years old.' } })
    @IsObject()
    answers: Record<string, unknown>;
}

export class ReviewSubmissionDto {
    @ApiProperty({ enum: [FormSubmissionStatus.UNDER_REVIEW, FormSubmissionStatus.REVIEWED, FormSubmissionStatus.REJECTED], description: 'New review status of the response.' })
    @IsEnum(FormSubmissionStatus)
    status: FormSubmissionStatus;

    @ApiProperty({ required: false, description: 'Reviewer notes (up to 2,000 characters).' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    review_notes?: string;
}

export const FormQuerySchema = BaseListQuerySchema.extend({
    kind: z.nativeEnum(CustomFormKind).optional().describe('Only forms of this kind.'),
    status: z.nativeEnum(CustomFormStatus).optional().describe('Only forms in this status. Ignored when `archived=true`.'),
    space_id: z.string().uuid().optional().describe('Only forms in this space (UUID).'),
    archived: boolish.describe('`true` lists archived forms only. By default archived forms are excluded.'),
});
export type FormQuery = z.infer<typeof FormQuerySchema>;

export const SubmissionQuerySchema = BaseListQuerySchema.extend({
    status: z.nativeEnum(FormSubmissionStatus).optional().describe('Only responses in this status. By default every status except `DRAFT`.'),
});
export type SubmissionQuery = z.infer<typeof SubmissionQuerySchema>;

/** Zod twins of the class DTOs above, for MCP tools (same fields and limits). */
export const CreateFormSchema = z.object({
    name: z.string().min(1).max(160),
    description: z.string().max(2000).optional(),
    kind: z.nativeEnum(CustomFormKind).optional(),
    space_id: z.string().uuid().optional(),
    fields_schema: FieldsSchema.optional().describe('Fields in display order: key (unique snake_case), type, label, description, required, visible, options [{ value, label }] for choice fields, scale { min, max } for SCALE. SECTION, PAGE_BREAK and DIVIDER are layout only.'),
    is_anonymous: z.boolean().optional().describe('Never store who responded. Locked after the first response.'),
    allow_multiple_submissions: z.boolean().optional(),
    requires_review: z.boolean().optional().describe('New responses start as UNDER_REVIEW.'),
    reviewer_membership_ids: z.array(z.string().uuid()).optional(),
    confirmation_message: z.string().max(1000).optional(),
    opens_at: z.string().datetime({ offset: true }).optional(),
    closes_at: z.string().datetime({ offset: true }).optional(),
});

export const UpdateFormSchema = CreateFormSchema.partial().extend({ id: z.string().uuid() });

export const PublishFormSchema = z.object({
    id: z.string().uuid(),
    change_summary: z.string().max(500).optional(),
});

export const CreateAssignmentSchema = z.object({
    id: z.string().uuid().describe('ID of the form.'),
    target_type: z.nativeEnum(FormAssignmentTargetType).describe('MEMBERSHIP, TEAM, DEPARTMENT, BRANCH or ORGANIZATION (every active member, no target_id).'),
    target_id: z.string().uuid().optional(),
    due_at: z.string().datetime({ offset: true }).optional(),
    message: z.string().max(1000).optional(),
});

export const SubmitFormSchema = z.object({
    id: z.string().uuid().describe('ID of the form.'),
    answers: z.record(z.string(), z.unknown()).describe('Answers keyed by field key: text, email, date (YYYY-MM-DD) as strings; number and scale as numbers; checkbox as boolean; single choice as an option value; multi choice as an array of option values.'),
});

export const ReviewSubmissionSchema = z.object({
    id: z.string().uuid().describe('ID of the form.'),
    submission_id: z.string().uuid().describe('ID of the response.'),
    status: z.enum([FormSubmissionStatus.UNDER_REVIEW, FormSubmissionStatus.REVIEWED, FormSubmissionStatus.REJECTED]),
    review_notes: z.string().max(2000).optional(),
});
