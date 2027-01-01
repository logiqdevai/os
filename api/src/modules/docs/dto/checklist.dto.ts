import { ApiProperty, OmitType, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsDateString, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { RecordEntityType, WikiChecklistAssigneeKind, WikiChecklistKind, WikiChecklistRunStatus } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish } from '@/shared/utils/pagination/pagination.utils';

export class ChecklistItemInputDto {
    @ApiProperty({ required: false, description: 'ID of an existing item to keep and update (UUID), when replacing items. Omit for a new item.' })
    @IsOptional()
    @IsUUID()
    id?: string;

    @ApiProperty({ example: 'Read the security policy', description: 'What needs to be done (1 to 200 characters).' })
    @IsString()
    @MinLength(1)
    @MaxLength(200)
    title: string;

    @ApiProperty({ required: false, description: 'Instructions for the item (up to 2,000 characters).' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    description?: string;

    @ApiProperty({ required: false, description: 'ID of a Docs page to read for this item (UUID).' })
    @IsOptional()
    @IsUUID()
    page_id?: string;

    @ApiProperty({ required: false, description: 'With `page_id`: the member must acknowledge the page, which adds it to their required reading and completes the item when acknowledged. Defaults to `false`.' })
    @IsOptional()
    @IsBoolean()
    requires_acknowledgement?: boolean;

    @ApiProperty({ required: false, description: 'ID of a form to fill in for this item (UUID).' })
    @IsOptional()
    @IsUUID()
    form_id?: string;

    @ApiProperty({ required: false, example: 7, description: 'Days after the run starts by which the item is due (0 to 365). The largest offset sets the default run due date.' })
    @IsOptional()
    @IsInt()
    @Min(0)
    @Max(365)
    due_offset_days?: number;

    @ApiProperty({ enum: WikiChecklistAssigneeKind, required: false, description: 'Who the item is for: the member the run is about (`SUBJECT`, default), their `MANAGER`, the `CHECKLIST_OWNER` or a `SPECIFIC_MEMBER` given in `assignee_membership_id`.' })
    @IsOptional()
    @IsEnum(WikiChecklistAssigneeKind)
    assignee_kind?: WikiChecklistAssigneeKind;

    @ApiProperty({ required: false, description: 'Membership ID of the named assignee (UUID). That member can see the run and complete the item.' })
    @IsOptional()
    @IsUUID()
    assignee_membership_id?: string;

    @ApiProperty({ required: false, description: 'Whether the item must be completed or skipped for the run to complete. Defaults to `true`.' })
    @IsOptional()
    @IsBoolean()
    is_required?: boolean;
}

export class CreateChecklistDto {
    @ApiProperty({ enum: WikiChecklistKind, description: 'What the checklist is for. `ONBOARDING` and `OFFBOARDING` runs are always about a member and are also started from member onboarding and offboarding; `OTHER` needs `kind_label`.' })
    @IsEnum(WikiChecklistKind)
    kind: WikiChecklistKind;

    @ApiProperty({ required: false, example: 'Office move', description: 'Own name of the kind (up to 60 characters). Required when `kind` is `OTHER`, cleared otherwise.' })
    @IsOptional()
    @IsString()
    @MaxLength(60)
    kind_label?: string;

    @ApiProperty({ example: 'Developer onboarding', description: 'Checklist name (1 to 120 characters).' })
    @IsString()
    @MinLength(1)
    @MaxLength(120)
    name: string;

    @ApiProperty({ required: false, description: 'What the checklist covers (up to 2,000 characters).' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    description?: string;

    @ApiProperty({ required: false, description: 'ID of the department the checklist is for (UUID).' })
    @IsOptional()
    @IsUUID()
    department_id?: string;

    @ApiProperty({ required: false, description: 'ID of the role the checklist is for (UUID).' })
    @IsOptional()
    @IsUUID()
    role_id?: string;

    @ApiProperty({ required: false, description: 'ID of the team the checklist is for (UUID).' })
    @IsOptional()
    @IsUUID()
    team_id?: string;

    @ApiProperty({ required: false, description: 'ID of the branch the checklist is for (UUID).' })
    @IsOptional()
    @IsUUID()
    branch_id?: string;

    @ApiProperty({ required: false, description: 'ID of a Docs page that explains the process (UUID), shown on every run.' })
    @IsOptional()
    @IsUUID()
    guide_page_id?: string;

    @ApiProperty({ required: false, description: 'Membership ID of the checklist owner (UUID). Defaults to you.' })
    @IsOptional()
    @IsUUID()
    owner_membership_id?: string;

    @ApiProperty({ required: false, description: 'Marks an onboarding or offboarding checklist as meant for members whose department or role match. Defaults to `true`.' })
    @IsOptional()
    @IsBoolean()
    auto_assign?: boolean;

    @ApiProperty({ required: false, description: 'Only active checklists can start runs.' })
    @IsOptional()
    @IsBoolean()
    is_active?: boolean;

    @ApiProperty({ type: [ChecklistItemInputDto], required: false, description: 'Initial items, in order. Create only; use the replace items endpoint afterwards.' })
    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => ChecklistItemInputDto)
    items?: ChecklistItemInputDto[];
}

export class UpdateChecklistDto extends PartialType(OmitType(CreateChecklistDto, ['items'] as const)) { }

export class ReplaceChecklistItemsDto {
    @ApiProperty({ type: [ChecklistItemInputDto], description: 'The complete item list, in order. Items left out are deleted.' })
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => ChecklistItemInputDto)
    items: ChecklistItemInputDto[];
}

/** 15 §3 — record types a checklist run can be about (customer, contact, deal, project, contract). */
export const CHECKLIST_RUN_RECORD_TYPES = [
    RecordEntityType.CRM_COMPANY,
    RecordEntityType.CRM_CONTACT,
    RecordEntityType.CRM_DEAL,
    RecordEntityType.PROJECT,
    RecordEntityType.CONTRACT,
] as const;
export type ChecklistRunRecordType = (typeof CHECKLIST_RUN_RECORD_TYPES)[number];

export class StartChecklistRunDto {
    @ApiProperty({ required: false, description: 'The member the run is about (new hire, leaver, release owner). Required for employee onboarding / offboarding; otherwise give a member, a record or both.' })
    @IsOptional()
    @IsUUID()
    subject_membership_id?: string;

    @ApiProperty({ required: false, enum: CHECKLIST_RUN_RECORD_TYPES, description: 'Type of the record the run is about: `CRM_COMPANY` (customer), `CRM_CONTACT`, `CRM_DEAL`, `PROJECT` or `CONTRACT`. Send with `entity_id`.' })
    @IsOptional()
    @IsIn(CHECKLIST_RUN_RECORD_TYPES)
    entity_type?: ChecklistRunRecordType;

    @ApiProperty({ required: false, description: 'ID of the customer, contact, deal, project or contract the run is about (UUID). Send with `entity_type`.' })
    @IsOptional()
    @IsUUID()
    entity_id?: string;

    @ApiProperty({ required: false, example: '2027-02-01T17:00:00Z', description: 'Due date of the run (ISO 8601 date-time). Defaults to the start time plus the largest item offset.' })
    @IsOptional()
    @IsDateString()
    due_at?: string;
}

export class SkipRunItemDto {
    @ApiProperty({ example: 'Laptop already issued last year', description: 'Why the item is skipped (1 to 500 characters).' })
    @IsString()
    @MinLength(1)
    @MaxLength(500)
    reason: string;
}

export const ChecklistQuerySchema = BaseListQuerySchema.extend({
    kind: z.nativeEnum(WikiChecklistKind).optional().describe('Only checklists of this kind.'),
    department_id: z.string().uuid().optional().describe('Only checklists for this department (UUID).'),
    role_id: z.string().uuid().optional().describe('Only checklists for this role (UUID).'),
    is_active: boolish.describe('`true` for active checklists only, `false` for inactive only.'),
    archived: boolish.describe('`true` lists archived checklists only. By default archived checklists are excluded.'),
});
export type ChecklistQuery = z.infer<typeof ChecklistQuerySchema>;

export const RunQuerySchema = BaseListQuerySchema.extend({
    status: z.nativeEnum(WikiChecklistRunStatus).optional().describe('Only runs in this status.'),
    checklist_id: z.string().uuid().optional().describe('Only runs of this checklist (UUID).'),
    subject_id: z.string().uuid().optional().describe('Only runs about this member (membership UUID). Applies only when you see all runs.'),
    kind: z.nativeEnum(WikiChecklistKind).optional().describe('Only runs of checklists of this kind.'),
    /** Runs about one record: both entity_type and entity_id. */
    entity_type: z.enum(CHECKLIST_RUN_RECORD_TYPES).optional().describe('Only runs about records of this type. Combine with `entity_id` for one record.'),
    entity_id: z.string().uuid().optional().describe('Only runs about this record (UUID).'),
    mine: boolish.describe('`true` limits the list to runs you are involved in, even if you hold `docs.checklists.manage`.'),
});
export type RunQuery = z.infer<typeof RunQuerySchema>;

/** Zod twins of the class DTOs above, for MCP tools (same fields and limits). */
const ChecklistItemInputSchema = z.object({
    id: z.string().uuid().optional().describe('ID of an existing item to keep and update, when replacing items. Omit for a new item.'),
    title: z.string().min(1).max(200),
    description: z.string().max(2000).optional(),
    page_id: z.string().uuid().optional().describe('Docs page to read for this item.'),
    requires_acknowledgement: z.boolean().optional().describe('With page_id: the member must acknowledge the page; acknowledging completes the item.'),
    form_id: z.string().uuid().optional().describe('Form to fill in for this item.'),
    due_offset_days: z.number().int().min(0).max(365).optional().describe('Days after the run starts by which the item is due.'),
    assignee_kind: z.nativeEnum(WikiChecklistAssigneeKind).optional().describe('SUBJECT (default), MANAGER, CHECKLIST_OWNER or SPECIFIC_MEMBER (with assignee_membership_id).'),
    assignee_membership_id: z.string().uuid().optional(),
    is_required: z.boolean().optional().describe('Defaults to true.'),
});

export const CreateChecklistSchema = z.object({
    kind: z.nativeEnum(WikiChecklistKind),
    kind_label: z.string().max(60).optional().describe('Own name of the kind. Required when kind is OTHER.'),
    name: z.string().min(1).max(120),
    description: z.string().max(2000).optional(),
    department_id: z.string().uuid().optional(),
    role_id: z.string().uuid().optional(),
    team_id: z.string().uuid().optional(),
    branch_id: z.string().uuid().optional(),
    guide_page_id: z.string().uuid().optional().describe('Docs page that explains the process, shown on every run.'),
    owner_membership_id: z.string().uuid().optional().describe('Defaults to the caller.'),
    auto_assign: z.boolean().optional(),
    is_active: z.boolean().optional().describe('Only active checklists can start runs.'),
    items: z.array(ChecklistItemInputSchema).optional().describe('Initial items, in order.'),
});

export const UpdateChecklistSchema = CreateChecklistSchema.omit({ items: true }).partial().extend({ id: z.string().uuid() });

export const ReplaceChecklistItemsSchema = z.object({
    id: z.string().uuid(),
    items: z.array(ChecklistItemInputSchema).describe('The complete item list, in order. Existing items left out are deleted.'),
});

export const SkipRunItemSchema = z.object({
    id: z.string().uuid().describe('ID of the checklist run.'),
    item_id: z.string().uuid().describe('ID of the run item (or of the checklist item it came from).'),
    reason: z.string().min(1).max(500),
});

export const StartChecklistRunSchema = z.object({
    checklist_id: z.string().uuid(),
    subject_membership_id: z.string().uuid().optional().describe('The member the run is about. Required for employee onboarding / offboarding.'),
    entity_type: z.enum(CHECKLIST_RUN_RECORD_TYPES).optional().describe('Type of the record the run is about: CRM_COMPANY (customer), CRM_CONTACT, CRM_DEAL, PROJECT or CONTRACT.'),
    entity_id: z.string().uuid().optional().describe('Id of that record (with entity_type).'),
    due_at: z.string().optional(),
});
