import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { BillingRatesService } from './billing-rates.service';
import { BillingRateQuery, BillingRateQuerySchema, CreateBillingRateDto, ResolveRateQuery, ResolveRateQuerySchema, UpdateBillingRateDto } from './dto/billing-rate.dto';

const RATE_ID = { name: 'id', description: 'ID of the rate (UUID).' };

/** /time/rates — sensitive (money): read needs time.rates.read, writes time.rates.manage. */
@ApiTags('Time · Rates')
@ApiBearerAuth()
@Controller('time/rates')
@UseGuards(JwtGuard, PermissionsGuard)
export class BillingRatesController {
    constructor(private readonly rates: BillingRatesService) { }

    @Get()
    @RequirePermission('time.rates.read')
    @ApiOperation({
        summary: 'List rates',
        description: [
            'Returns a page of hourly billing rates (what customers are charged) and cost rates (what the time costs you), each with its project, member, activity type and product, and `_count` of the entries that were billed or costed with it.',
            '',
            '`status` picks rates by their dates relative to today: `active` (default; valid today and not archived), `scheduled` (starting later), `expired` (ended before today), `archived` or `all`. Filter further by `kind`, `scope`, project, member or activity type; `search` matches the rate name and project name. Results are grouped by kind and scope, then sorted by `order_by` = `effective_from` (default), `hourly_rate` or `created_at`.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(BillingRateQuerySchema)) query: BillingRateQuery) {
        return this.rates.findAll(ctx, query);
    }

    @Get('resolve')
    @RequirePermission('time.rates.read')
    @ApiOperation({
        summary: 'Resolve the rates for a member and date',
        description: [
            'Tells you which billing and cost rate a time entry would get for a member, optional project and activity type, on a date (today when omitted). Use it to preview the price of time before logging it.',
            '',
            '**Billing** picks the most specific rate valid on that date: project + member, then project, then member, then product (a `PRODUCT` rate for the default product in the project billing settings), then organization. At the same level a rate bound to the activity type wins over a generic one, and a rate bound to another activity never applies. Among equals the most recent `effective_from` wins.',
            '',
            '**Cost** uses a member cost rate, then the organization cost rate, then the hourly cost rate from the member\'s employee compensation (`source: "compensation"`, `id: null`).',
            '',
            'The response has `date` and `billing` / `cost`, each `{ id, hourly_rate, currency, scope, source }` or `null` when no rate applies.',
        ].join('\n'),
    })
    resolve(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ResolveRateQuerySchema)) query: ResolveRateQuery) {
        return this.rates.resolve(ctx, query);
    }

    @Get(':id')
    @RequirePermission('time.rates.read')
    @ApiOperation({
        summary: 'Get a rate',
        description: 'Returns one rate with its target (project, member, activity type, product) and `_count.billed_entries` / `_count.costed_entries`. A rate with any counted entries is in use and can only change its name, notes and end date.',
    })
    @ApiParam(RATE_ID)
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.rates.findOne(ctx, id);
    }

    @Post()
    @RequirePermission('time.rates.manage')
    @ApiOperation({
        summary: 'Create a rate',
        description: [
            'Creates an hourly rate valid from `effective_from` until `effective_to` (open-ended when omitted). `kind` is `BILLING` (default) or `COST`.',
            '',
            '**Scope and target.** `ORGANIZATION` needs no target; `PROJECT` needs `project_id`; `MEMBER` needs `membership_id`; `PROJECT_MEMBER` needs both; `PRODUCT` needs `product_id` (`400` `scope_target_required` otherwise). Targets that do not belong to the scope are ignored. Cost rates can only be `ORGANIZATION` or `MEMBER` (`400` `invalid_cost_scope`). Add `activity_type_id` to make the rate apply only to that activity. A `PRODUCT` rate prices time on projects whose billing settings use that product as their default product.',,
            '',
            '**Overlaps.** Two live rates of the same kind, scope, target and activity type cannot cover the same days: `409` `rate_overlap` with the conflicting `rate_id`. End-date the existing rate first.',
            '',
            'New rates apply to entries created or edited afterwards; existing entries keep the rate snapshotted on them. Records the `time.rate.created` audit event and emits `time.rate.created`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateBillingRateDto) {
        return this.rates.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('time.rates.manage')
    @ApiOperation({
        summary: 'Update a rate',
        description: [
            'Changes a rate. Scope, kind and target cannot change. While no entry uses the rate you can change everything else; once entries were billed or costed with it, only `name`, `notes` and `effective_to` can change, and `hourly_rate`, `currency` or `effective_from` answer `409` `rate_in_use`. To change a price in use, end-date the rate and create a new one.',
            '',
            'The overlap check runs again (`409` `rate_overlap`). Records the `time.rate.updated` audit event and emits `time.rate.updated`.',
        ].join('\n'),
    })
    @ApiParam(RATE_ID)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBillingRateDto) {
        return this.rates.update(ctx, id, dto);
    }

    @Post(':id/archive')
    @RequirePermission('time.rates.manage')
    @ApiOperation({
        summary: 'Archive a rate',
        description: 'Archives a rate so it no longer applies to new or edited entries. Entries that already carry it keep their snapshot. Archived rates stay listed with `status=archived` and can be restored. Emits `time.rate.archived`.',
    })
    @ApiParam(RATE_ID)
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.rates.archive(ctx, id);
    }

    @Post(':id/restore')
    @RequirePermission('time.rates.manage')
    @ApiOperation({
        summary: 'Restore a rate',
        description: 'Un-archives a rate so it applies again. Refused with `409` `rate_overlap` when a live rate for the same kind, scope, target and activity type now covers any of its days. Restoring a rate that is not archived returns it unchanged. Emits `time.rate.restored`.',
    })
    @ApiParam(RATE_ID)
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.rates.restore(ctx, id);
    }
}
