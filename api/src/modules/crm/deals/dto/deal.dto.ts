import { ApiProperty, OmitType, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsDateString, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { CrmDealStatus } from 'generated/prisma';
import { z } from 'zod';
import { CustomFieldValuesSchema } from '../../custom-fields/dto/custom-field.dto';
import { BaseListQuerySchema, boolish, csv } from '@/shared/utils/pagination/pagination.utils';

export class CreateDealDto {
    @ApiProperty({ example: 'Acme — website redesign', description: 'Deal name (1–200 characters).' }) @IsString() @MinLength(1) @MaxLength(200) name: string;
    @ApiProperty({ required: false, description: 'Pipeline of the deal. Defaults to the default pipeline.' }) @IsOptional() @IsUUID() pipeline_id?: string;
    @ApiProperty({ required: false, description: 'Starting stage; must belong to the pipeline. Defaults to the first open stage. Creating a deal directly in the won or lost stage closes it immediately.' }) @IsOptional() @IsUUID() stage_id?: string;
    @ApiProperty({ required: false, description: 'Customer company. Winning the deal turns a prospect company into a customer.' }) @IsOptional() @IsUUID() company_id?: string;
    @ApiProperty({ required: false, description: 'Main contact for the deal.' }) @IsOptional() @IsUUID() primary_contact_id?: string;
    @ApiProperty({ required: false, description: 'Owner (membership ID). Defaults to you. Setting anyone else as owner, secondary owner or project manager needs `crm.deals.assign`.' }) @IsOptional() @IsUUID() owner_membership_id?: string;
    @ApiProperty({ required: false, description: 'Secondary owner (membership ID); they also see the deal in their scope.' }) @IsOptional() @IsUUID() secondary_owner_membership_id?: string;
    @ApiProperty({ required: false, description: 'Project manager who will deliver the work (membership ID); they also see the deal in their scope.' }) @IsOptional() @IsUUID() project_manager_membership_id?: string;
    @ApiProperty({ required: false, description: 'Team responsible for the deal. Defaults to the team of the pipeline.' }) @IsOptional() @IsUUID() team_id?: string;
    @ApiProperty({ required: false, description: 'Branch the deal belongs to; affects branch-scoped visibility.' }) @IsOptional() @IsUUID() branch_id?: string;
    @ApiProperty({ required: false, description: 'Deal value in `currency`. Ignored without `crm.financials.read`, and on update once the deal has line items (the value is then derived from them).', example: 18000 }) @IsOptional() @IsNumber() @Min(0) value?: number;
    @ApiProperty({ required: false, description: "ISO 4217 currency code. Defaults to the pipeline's currency, then the organization's.", example: 'EUR' }) @IsOptional() @IsString() @Length(3, 3) currency?: string;
    @ApiProperty({ required: false, description: 'Win probability in percent. Defaults to the probability of the stage.' }) @IsOptional() @IsInt() @Min(0) @Max(100) probability?: number;
    @ApiProperty({ required: false, example: '2026-12-31', description: 'Expected close date (YYYY-MM-DD). Drives the forecast. Send an empty value on update to clear it.' }) @IsOptional() @IsDateString() expected_close_date?: string;
    @ApiProperty({ required: false, description: 'Deal type ID (new business, upsell, renewal …), from `deal_types` of the CRM settings.' }) @IsOptional() @IsUUID() deal_type_id?: string;
    @ApiProperty({ required: false, description: 'Where the deal came from (a lead source ID).' }) @IsOptional() @IsUUID() lead_source_id?: string;
    @ApiProperty({ required: false, description: 'Main competitor for the deal.' }) @IsOptional() @IsString() @MaxLength(120) competitor?: string;
    @ApiProperty({ required: false, description: 'Next step, up to 500 characters.' }) @IsOptional() @IsString() @MaxLength(500) next_step?: string;
    @ApiProperty({ required: false, description: 'Description, up to 5,000 characters.' }) @IsOptional() @IsString() @MaxLength(5000) description?: string;
    @ApiProperty({ required: false, type: [String], description: 'Additional contacts to put on the deal, besides the primary contact. Manage them later with the deal contacts endpoints.' }) @IsOptional() @IsArray() @IsUUID('4', { each: true }) contact_ids?: string[];
    @ApiProperty({ required: false, description: 'Custom field values keyed by field key, for example `{ "customer_tier": "enterprise" }`. `null` clears a value. Unknown keys are rejected.' }) @IsOptional() @IsObject() custom_fields?: Record<string, unknown>;
}

export class UpdateDealDto extends PartialType(OmitType(CreateDealDto, ['pipeline_id', 'stage_id', 'contact_ids'] as const)) { }

export class ChangeStageDto {
    @ApiProperty({ description: 'Target stage. A stage of another pipeline moves the deal to that pipeline.' }) @IsUUID() stage_id: string;
    @ApiProperty({ required: false, description: 'Win probability in percent, overriding the stage default.' }) @IsOptional() @IsInt() @Min(0) @Max(100) probability?: number;
    @ApiProperty({ required: false, description: 'Loss reason ID. Required when moving to the lost stage.' }) @IsOptional() @IsUUID() lost_reason_id?: string;
    @ApiProperty({ required: false, description: 'Lost stage: free-text explanation, up to 1,000 characters.' }) @IsOptional() @IsString() @MaxLength(1000) lost_reason?: string;
    @ApiProperty({ required: false, description: 'Lost stage: competitor the deal was lost to.' }) @IsOptional() @IsString() @MaxLength(120) competitor?: string;
    @ApiProperty({ required: false, description: 'Won stage: note about the win, up to 1,000 characters.' }) @IsOptional() @IsString() @MaxLength(1000) won_note?: string;
    @ApiProperty({ required: false, description: 'Won or lost stage: close date (YYYY-MM-DD). Defaults to today.', example: '2026-03-15' }) @IsOptional() @IsDateString() actual_close_date?: string;
    @ApiProperty({ required: false, description: 'Won stage: turn a prospect company into a customer and move it to the first customer lifecycle stage. Default `true`.' }) @IsOptional() @IsBoolean() set_customer?: boolean;
}

export class WonDealDto {
    @ApiProperty({ required: false, description: 'Note about the win, up to 1,000 characters.' }) @IsOptional() @IsString() @MaxLength(1000) won_note?: string;
    @ApiProperty({ required: false, description: 'Close date (YYYY-MM-DD). Defaults to today.', example: '2026-03-15' }) @IsOptional() @IsDateString() actual_close_date?: string;
    @ApiProperty({ required: false, description: 'Turn a prospect company into a customer and move it to the first customer lifecycle stage. Default `true`.' }) @IsOptional() @IsBoolean() set_customer?: boolean;
}

export class LostDealDto {
    @ApiProperty({ description: 'Loss reason ID from the CRM settings.' }) @IsUUID() lost_reason_id: string;
    @ApiProperty({ required: false, description: 'Free-text explanation, up to 1,000 characters.' }) @IsOptional() @IsString() @MaxLength(1000) lost_reason?: string;
    @ApiProperty({ required: false, description: 'Competitor the deal was lost to.' }) @IsOptional() @IsString() @MaxLength(120) competitor?: string;
    @ApiProperty({ required: false, description: 'Close date (YYYY-MM-DD). Defaults to today.', example: '2026-03-15' }) @IsOptional() @IsDateString() actual_close_date?: string;
}

export class ReopenDealDto {
    @ApiProperty({ required: false, description: 'Open stage of the same pipeline to return to. Defaults to the last open stage the deal was in, or the first open stage.' }) @IsOptional() @IsUUID() stage_id?: string;
}

export class LineItemInputDto {
    @ApiProperty({ required: false, description: 'Product or service from the catalog this line is based on.' }) @IsOptional() @IsUUID() product_id?: string;
    @ApiProperty({ description: 'Line name (1–200 characters).', example: 'Website design' }) @IsString() @MinLength(1) @MaxLength(200) name: string;
    @ApiProperty({ required: false, description: 'Line description, up to 2,000 characters.' }) @IsOptional() @IsString() @MaxLength(2000) description?: string;
    @ApiProperty({ description: 'Quantity.', example: 1 }) @IsNumber() @Min(0) quantity: number;
    @ApiProperty({ description: 'Price per unit, before discount and tax, in the deal currency.', example: 9500 }) @IsNumber() @Min(0) unit_price: number;
    @ApiProperty({ required: false, description: 'Line discount in percent (0–100).' }) @IsOptional() @IsNumber() @Min(0) @Max(100) discount_percent?: number;
    @ApiProperty({ required: false, description: 'Tax rate in percent (0–100), applied to the net amount.' }) @IsOptional() @IsNumber() @Min(0) @Max(100) tax_percent?: number;
    @ApiProperty({ required: false, description: 'Recurring line; counts toward `recurring_value` instead of `one_time_value`.' }) @IsOptional() @IsBoolean() is_recurring?: boolean;
    @ApiProperty({ required: false, description: 'Recurring lines: `monthly` (default), `quarterly`, `annual` or `custom`.' }) @IsOptional() @IsString() @MaxLength(20) billing_frequency?: string;
}

export class ReplaceLineItemsDto {
    @ApiProperty({ type: [LineItemInputDto], description: 'The complete list of line items, in display order. An empty list removes all lines.' }) @IsArray() @ValidateNested({ each: true }) @Type(() => LineItemInputDto) items: LineItemInputDto[];
    @ApiProperty({ required: false, description: 'Order-level discount in percent, applied after line discounts. Defaults to the current discount. Above the limit of your discount policy it needs `crm.deals.approve_discount`.' }) @IsOptional() @IsNumber() @Min(0) @Max(100) discount_percent?: number;
}

export class DealContactDto {
    @ApiProperty({ description: 'Contact to put on the deal.' }) @IsUUID() contact_id: string;
    @ApiProperty({ required: false, description: 'Role of the contact on this deal, free text (for example `Decision maker`).' }) @IsOptional() @IsString() @MaxLength(60) role?: string;
}

// ---- Zod twins (MCP) and query schemas -------------------------------------------

export const CreateDealSchema = z.object({
    name: z.string().min(1).max(200),
    pipeline_id: z.string().uuid().optional(),
    stage_id: z.string().uuid().optional(),
    company_id: z.string().uuid().optional(),
    primary_contact_id: z.string().uuid().optional(),
    owner_membership_id: z.string().uuid().optional(),
    secondary_owner_membership_id: z.string().uuid().optional(),
    project_manager_membership_id: z.string().uuid().optional(),
    team_id: z.string().uuid().optional(),
    branch_id: z.string().uuid().optional(),
    value: z.number().min(0).optional(),
    currency: z.string().length(3).optional(),
    probability: z.number().int().min(0).max(100).optional(),
    expected_close_date: z.string().optional().describe('YYYY-MM-DD'),
    deal_type_id: z.string().uuid().optional().describe('Deal type id (deal_types in crm_settings_list)'),
    lead_source_id: z.string().uuid().optional(),
    competitor: z.string().max(120).optional(),
    next_step: z.string().max(500).optional(),
    description: z.string().max(5000).optional(),
    contact_ids: z.array(z.string().uuid()).optional(),
    custom_fields: CustomFieldValuesSchema.optional().describe('Custom field values keyed by field key; null clears'),
});
export const UpdateDealSchema = CreateDealSchema.omit({ pipeline_id: true, stage_id: true, contact_ids: true }).partial().extend({ id: z.string().uuid() });
export const ChangeStageSchema = z.object({
    id: z.string().uuid(),
    stage_id: z.string().uuid(),
    probability: z.number().int().min(0).max(100).optional(),
    lost_reason_id: z.string().uuid().optional(),
    lost_reason: z.string().max(1000).optional(),
    competitor: z.string().max(120).optional(),
    won_note: z.string().max(1000).optional(),
    actual_close_date: z.string().optional(),
    set_customer: z.boolean().optional(),
});
export const WonDealSchema = z.object({
    won_note: z.string().max(1000).optional().describe('Note about the win.'),
    actual_close_date: z.string().optional().describe('Close date (YYYY-MM-DD). Defaults to today.'),
    set_customer: z.boolean().optional().describe('Turn a prospect company into a customer. Default true.'),
});
export const LostDealSchema = z.object({
    lost_reason_id: z.string().uuid().describe('Loss reason ID from the CRM settings (crm_settings_list).'),
    lost_reason: z.string().max(1000).optional().describe('Free-text explanation.'),
    competitor: z.string().max(120).optional().describe('Competitor the deal was lost to.'),
    actual_close_date: z.string().optional().describe('Close date (YYYY-MM-DD). Defaults to today.'),
});
export const ReopenDealSchema = z.object({
    stage_id: z.string().uuid().optional().describe('Open stage of the same pipeline. Defaults to the last open stage the deal was in.'),
});
export const LineItemInputSchema = z.object({
    product_id: z.string().uuid().optional().describe('Catalog product or service the line is based on.'),
    name: z.string().min(1).max(200),
    description: z.string().max(2000).optional(),
    quantity: z.number().min(0),
    unit_price: z.number().min(0).describe('Price per unit before discount and tax, in the deal currency.'),
    discount_percent: z.number().min(0).max(100).optional(),
    tax_percent: z.number().min(0).max(100).optional().describe('Tax rate applied to the net amount.'),
    is_recurring: z.boolean().optional(),
    billing_frequency: z.string().max(20).optional().describe('Recurring lines: monthly (default), quarterly, annual or custom.'),
});
export const ReplaceLineItemsSchema = z.object({
    items: z.array(LineItemInputSchema).describe('The complete list of line items in display order. An empty list removes all lines.'),
    discount_percent: z.number().min(0).max(100).optional().describe('Order discount in percent after line discounts. Defaults to the current discount.'),
});
export const DealContactSchema = z.object({
    contact_id: z.string().uuid(),
    role: z.string().max(60).optional().describe('Role of the contact on this deal, e.g. "Decision maker".'),
});

export const DealQuerySchema = BaseListQuerySchema.extend({
    pipeline_id: z.string().uuid().optional().describe('Only deals in this pipeline.'),
    stage_id: z.string().uuid().optional().describe('Only deals in this stage.'),
    status: csv(z.nativeEnum(CrmDealStatus)).meta({ description: 'Only deals in these statuses, comma-separated.', example: 'OPEN' }),
    owner: z.string().optional().describe('`me` for your own deals, `unassigned` for deals without an owner, or a membership ID.'),
    company_id: z.string().uuid().optional().describe('Only deals of this company.'),
    contact_id: z.string().uuid().optional().describe('Only deals with this contact as primary or additional contact.'),
    team_id: z.string().uuid().optional().describe('Only deals of this team.'),
    branch_id: z.string().uuid().optional().describe('Only deals of this branch.'),
    close_from: z.string().optional().meta({ description: 'Earliest expected close date (YYYY-MM-DD).', example: '2026-01-01' }),
    close_to: z.string().optional().meta({ description: 'Latest expected close date (YYYY-MM-DD).', example: '2026-03-31' }),
    tag_id: z.string().uuid().optional().describe('Only deals carrying this tag.'),
    /** Custom-field filter (02 §26): records whose value of field `cf_key` contains `cf_value`. */
    cf_key: z.string().max(50).optional().describe('Custom field key to filter on; use with `cf_value`.'),
    cf_value: z.string().max(200).optional().describe('Only deals whose value of the `cf_key` custom field contains this text.'),
    archived: boolish.describe('`true` lists only archived deals; otherwise archived deals are left out.'),
});
export type DealQuery = z.infer<typeof DealQuerySchema>;

export const BoardQuerySchema = z.object({
    pipeline_id: z.string().uuid().optional().describe('Pipeline to show. Defaults to the default pipeline.'),
    owner: z.string().optional().describe('`me` for your own deals, `unassigned` for deals without an owner, or a membership ID.'),
    team_id: z.string().uuid().optional().describe('Only deals of this team.'),
    search: z.string().trim().optional().describe('Case-insensitive match on deal name or company name.'),
    /** Cards per column. */
    per_stage: z.coerce.number().int().min(1).max(200).optional().default(50).describe('Maximum cards returned per stage (1–200, default 50). Counts and totals always cover the whole stage.'),
    /** Won/lost columns show deals closed in the last N days. */
    closed_days: z.coerce.number().int().min(0).max(365).optional().default(30).describe('Won and lost columns only show deals updated in the last N days (0–365, default 30).'),
});
export type BoardQuery = z.infer<typeof BoardQuerySchema>;
