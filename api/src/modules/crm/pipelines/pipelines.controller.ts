import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { CrmPipelinesService } from './pipelines.service';
import { CreatePipelineDto, ReplaceStagesDto, UpdatePipelineDto } from './dto/pipeline.dto';

@ApiTags('CRM · Pipelines')
@ApiBearerAuth()
@Controller('crm/pipelines')
@UseGuards(JwtGuard, PermissionsGuard)
export class CrmPipelinesController {
    constructor(private readonly pipelines: CrmPipelinesService) { }

    @Get()
    @RequireAnyPermission('crm.deals.read', 'crm.pipelines.manage', 'crm.forecast.read', 'crm.dashboards.read')
    @ApiOperation({
        summary: 'List pipelines',
        description: [
            'Returns the deal pipelines with their stages in order, the owning team and the number of open deals (`_count.deals`). The default pipeline comes first, then the rest by name.',
            '',
            'The first call for an organization creates the default "Sales" pipeline. Archived pipelines are left out unless you pass `archived=true` and hold `crm.pipelines.manage`.',
        ].join('\n'),
    })
    @ApiQuery({ name: 'archived', required: false, description: 'Pass `true` to include archived pipelines. Only honored with `crm.pipelines.manage`.', schema: { type: 'string', enum: ['true', 'false'] } })
    findAll(@CurrentOrg() ctx: OrgContext, @Query('archived') archived?: string) {
        return this.pipelines.findAll(ctx, archived === 'true' && ctx.can('crm.pipelines.manage'));
    }

    @Get(':id')
    @RequireAnyPermission('crm.deals.read', 'crm.pipelines.manage')
    @ApiOperation({
        summary: 'Get a pipeline',
        description: 'Returns one pipeline, archived or not, with its ordered stages (probability, forecast category, won/lost flags, stale limit, color) and its team. Answers `404` `pipeline_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the pipeline (UUID).' })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.pipelines.findOne(ctx, id);
    }

    @Post()
    @RequirePermission('crm.pipelines.manage')
    @ApiOperation({
        summary: 'Create a pipeline',
        description: [
            "Creates a deal pipeline with the given stages, or the eight standard stages when `stages` is omitted. Currency defaults to the organization's currency. With `is_default: true` it becomes the default pipeline.",
            '',
            'Records a `crm.pipeline.created` audit event and publishes the event of the same name.',
            '',
            '**Errors.** `400` `invalid_stages` unless there is exactly one won stage, one lost stage and at least one open stage.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreatePipelineDto) {
        return this.pipelines.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('crm.pipelines.manage')
    @ApiOperation({
        summary: 'Update a pipeline',
        description: 'Changes the name, description, currency, team, default flag or what an accepted proposal does to the linked deal (`win_on_proposal_accept`, `customer_on_proposal_accept`). When `stages` is included, the stage list is replaced with the same rules as the replace-stages endpoint. Records a `crm.pipeline.updated` audit event and publishes the event of the same name. Answers `404` `pipeline_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the pipeline (UUID).' })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePipelineDto) {
        return this.pipelines.update(ctx, id, dto);
    }

    @Put(':id/stages')
    @RequirePermission('crm.pipelines.manage')
    @ApiOperation({
        summary: 'Replace pipeline stages',
        description: [
            'Replaces the complete, ordered stage list. Stages with an `id` are kept and updated (renaming or moving them leaves their deals in place), stages without one are created, and existing stages left out are deleted.',
            '',
            'Records a `crm.pipeline.stages_changed` audit event and publishes `crm.pipeline.updated`. Returns the pipeline with its new stages.',
            '',
            '**Errors.** `400` `invalid_stages` (exactly one won, one lost and at least one open stage); `400` `stage_not_in_pipeline` for an `id` from another pipeline; `409` `stage_has_deals` when a removed stage still holds deals.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the pipeline (UUID).' })
    replaceStages(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReplaceStagesDto) {
        return this.pipelines.replaceStages(ctx, id, dto.stages);
    }

    @Post(':id/archive')
    @RequirePermission('crm.pipelines.manage')
    @ApiOperation({
        summary: 'Archive a pipeline',
        description: 'Hides a pipeline from lists and pickers. Closed deals keep it. Records a `crm.pipeline.archived` audit event and publishes the event of the same name. Answers `409` `pipeline_is_default` for the default pipeline and `409` `pipeline_has_open_deals` while it holds open deals.',
    })
    @ApiParam({ name: 'id', description: 'ID of the pipeline (UUID).' })
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.pipelines.archive(ctx, id);
    }

    @Post(':id/restore')
    @RequirePermission('crm.pipelines.manage')
    @ApiOperation({
        summary: 'Restore a pipeline',
        description: 'Brings an archived pipeline back into lists and pickers and returns it with its stages. Idempotent: restoring an active pipeline returns it unchanged. Records a `crm.pipeline.restored` audit event.',
    })
    @ApiParam({ name: 'id', description: 'ID of the pipeline (UUID).' })
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.pipelines.restore(ctx, id);
    }
}
