import { Body, Controller, Get, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { ZBody } from '@/shared/pipes/zod-body.pipe';
import { CrmMergeService } from './merge.service';
import { CrmDuplicatesService } from './duplicates.service';
import { DismissSchema, DuplicateRuleInput, DuplicateRuleSchema, DuplicatesQuery, DuplicatesQuerySchema } from './dto/duplicates.dto';
import { MergeInput, MergePreviewQuery, MergePreviewQuerySchema, MergeSchema } from './dto/merge.dto';

const MERGE_ANY = ['crm.companies.merge', 'crm.contacts.merge', 'crm.leads.merge', 'crm.deals.merge'];
const READ_ANY = ['crm.companies.read', 'crm.contacts.read', 'crm.leads.read'];
const UPDATE_ANY = ['crm.companies.update', 'crm.contacts.update', 'crm.leads.update'];

/** 02 §22 — duplicates inbox and record merge (mockups `duplicates`, `company-merge`). Per-entity keys are checked in the services. */
@ApiTags('CRM · Duplicates & merge')
@ApiBearerAuth()
@Controller('crm')
@UseGuards(JwtGuard, PermissionsGuard)
export class CrmMergeController {
    constructor(private readonly merges: CrmMergeService, private readonly duplicates: CrmDuplicatesService) { }

    @Get('duplicates')
    @RequireAnyPermission(...READ_ANY)
    @ApiOperation({
        summary: 'List duplicate candidates',
        description: [
            'Finds likely duplicate pairs among the active companies, contacts or leads in your scope, computed on request. Leads already converted are skipped. You need the read permission of that type (for example `crm.contacts.read`).',
            '',
            'Each pair has the two `records`, the `reasons` (match keys that matched) and a `score` from 1 to 100. Pairs below `min_score` and pairs dismissed as not duplicates are left out; results are sorted by score. The response also includes `total`, the `match_keys` used and `can_merge` (whether you hold the merge permission).',
            '',
            'Nothing is merged automatically: use the merge preview and merge endpoints to act on a pair.',
        ].join('\n'),
    })
    find(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(DuplicatesQuerySchema)) q: DuplicatesQuery) {
        return this.duplicates.find(ctx, q);
    }

    @Post('duplicates/dismiss')
    @RequireAnyPermission(...UPDATE_ANY)
    @ApiOperation({
        summary: 'Dismiss a duplicate pair',
        description: 'Marks two records as not duplicates, so the pair no longer appears in the duplicate candidates. Idempotent. Needs the update permission of the record type. Records a `crm.duplicate.dismissed` audit event and publishes the event of the same name. Answers `404` `reference_not_found` when either record does not exist.',
    })
    dismiss(@CurrentOrg() ctx: OrgContext, @Body(ZBody(DismissSchema)) dto: z.infer<typeof DismissSchema>) {
        return this.duplicates.dismiss(ctx, dto);
    }

    @Get('duplicate-rules')
    @RequirePermission('crm.settings.manage')
    @ApiOperation({
        summary: 'List duplicate rules',
        description: 'Returns the duplicate detection rule for companies, contacts and leads: match keys, minimum score and flags. Types without a saved rule return the defaults (`id: null`, minimum score 50): companies match on name, domain, VAT, tax ID, email and phone; contacts and leads on email, phone and name.',
    })
    rules(@CurrentOrg() ctx: OrgContext) {
        return this.duplicates.rules(ctx);
    }

    @Put('duplicate-rules')
    @RequirePermission('crm.settings.manage')
    @ApiOperation({
        summary: 'Save a duplicate rule',
        description: 'Creates or replaces the duplicate detection rule of one record type. The rule decides which keys are compared and the minimum score for the duplicate candidates list. Records a `crm.duplicate_rule.updated` audit event.',
    })
    saveRule(@CurrentOrg() ctx: OrgContext, @Body(ZBody(DuplicateRuleSchema)) dto: DuplicateRuleInput) {
        return this.duplicates.saveRule(ctx, dto);
    }

    @Get('merge/preview')
    @RequireAnyPermission(...MERGE_ANY)
    @ApiOperation({
        summary: 'Preview a merge',
        description: [
            'Compares 2–5 records of one type before merging them. You need the merge permission of that type (for example `crm.companies.merge`) and every record must be in your update scope.',
            '',
            'The response lists the `records` (with `updated_at` and custom field values), and for each mergeable field the value on every record with a display `label`, whether the values differ and a `suggested_record_id` (the most recently updated record with a value). `moves` counts the related records (contacts, deals, activities, notes, tags, proposals, invoices and more) that will move to the survivor. `can_assign` says whether you may pick owner fields. Money fields are left out without `crm.financials.read`.',
            '',
            '**Errors.** `403` `permission_denied`; `404` `merge_record_not_found` when a record does not exist, was already merged or is outside your scope.',
        ].join('\n'),
    })
    preview(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(MergePreviewQuerySchema)) q: MergePreviewQuery) {
        return this.merges.preview(ctx, q);
    }

    @Post('merge')
    @RequireAnyPermission(...MERGE_ANY)
    @ApiOperation({
        summary: 'Merge records',
        description: [
            'Merges up to four companies, contacts, leads or deals into a survivor in one transaction. This cannot be undone.',
            '',
            'The survivor keeps its ID and takes the field values you pick in `field_choices`. Every related record pointing at the merged records (contacts, deals, activities, proposals, contracts, invoices, tickets, files and more), plus notes, tags and custom field values, is moved to the survivor; the survivor keeps its own custom field values when both have one. Merged records are archived with `merged_into_id`, so old links still resolve. Contact roles are combined.',
            '',
            'Returns `{ survivor_id, merged_ids, moved_counts, kept_on_merged }`; `kept_on_merged` lists relations that could not move because of a uniqueness clash and stayed on the archived record. Records a `crm.<type>.merged` audit event and publishes the event of the same name.',
            '',
            '**Errors.** `403` `permission_denied` without the merge permission, or when choosing an owner field without the assign permission; `400` `merge_nothing`; `400` `merge_field_invalid`; `400` `merge_choice_invalid`; `404` `merge_record_not_found`; `409` `merge_conflict` when `expected_updated_at` no longer matches.',
        ].join('\n'),
    })
    merge(@CurrentOrg() ctx: OrgContext, @Body(ZBody(MergeSchema)) dto: MergeInput) {
        return this.merges.merge(ctx, dto);
    }
}
