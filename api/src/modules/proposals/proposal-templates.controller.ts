import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { ProposalTemplatesService } from './proposal-templates.service';
import { CreateProposalTemplateDto, UpdateProposalTemplateDto } from './dto/proposal-template.dto';
import { ProposalTemplateQuery, ProposalTemplateQuerySchema } from './dto/proposal-query.schema';

const TEMPLATE_PARAM = { name: 'id', description: 'ID of the proposal template (UUID).' };
@ApiTags('Proposals · Templates')
@ApiBearerAuth()
@Controller('proposal-templates')
@UseGuards(JwtGuard, PermissionsGuard)
export class ProposalTemplatesController {
    constructor(private readonly templates: ProposalTemplatesService) { }

    @Get()
    @RequireAnyPermission('proposals.templates.manage', 'proposals.proposals.create')
    @ApiOperation({
        summary: 'List proposal templates',
        description: 'Returns a paginated list of proposal templates, the default template first. `search` matches name and description; filter by `work_type` and `language`. Archived templates are excluded unless `archived=true`, which returns only archived ones. Sort with `order_by` on `name` (default), `updated_at` or `created_at`. Each template includes its sections, defaults, current `version` and the number of proposals that use it.',
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ProposalTemplateQuerySchema)) query: ProposalTemplateQuery) {
        return this.templates.findAll(ctx, query);
    }

    @ApiOperation({
        summary: 'Get a proposal template',
        description: 'Returns the template with its sections, defaults (payment terms, line items, payment schedule, tax), variables and validity, the 20 most recent version snapshots (number, change summary, author, date) and the number of proposals created from it. `404` `proposal_template_not_found`.',
    })
    @ApiParam(TEMPLATE_PARAM)
    @Get(':id')
    @RequireAnyPermission('proposals.templates.manage', 'proposals.proposals.create')
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.findOne(ctx, id);
    }

    @ApiOperation({
        summary: 'Create a proposal template',
        description: [
            'Creates a template and its first version snapshot. Proposals created from it copy its sections (with `{{variables}}` such as `{{customer.name}}`), default line items, payment schedule, payment terms and validity days; later template changes never touch existing proposals.',
            '',
            'With `is_default: true` it becomes the organization default and the previous default is unset. Records an audit event and publishes `proposals.template.created`.',
        ].join('\n'),
    })
    @Post()
    @RequirePermission('proposals.templates.manage')
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateProposalTemplateDto) {
        return this.templates.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('proposals.templates.manage')
    @ApiParam(TEMPLATE_PARAM)
    @ApiOperation({
        summary: 'Update a proposal template',
        description: 'Changes the fields you send. When `sections`, `defaults`, `variables` or `default_validity_days` change, the template `version` goes up and a new immutable version snapshot is stored with `change_summary`. `is_default: true` unsets the previous default. Proposals already created are not affected. `404` `proposal_template_not_found`. Records an audit event and publishes `proposals.template.updated`.',
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProposalTemplateDto) {
        return this.templates.update(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Duplicate a proposal template',
        description: 'Creates a new template named "<name> (copy)" with the same description, work type, language, sections, defaults, variables and validity. The copy is never the default. Returns the new template. Records an audit event and publishes `proposals.template.created`. `404` `proposal_template_not_found`.',
    })
    @ApiParam(TEMPLATE_PARAM)
    @Post(':id/duplicate')
    @RequirePermission('proposals.templates.manage')
    duplicate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.duplicate(ctx, id);
    }

    @ApiOperation({
        summary: 'Archive a proposal template',
        description: 'Sets `archived_at` so the template leaves the list and the new-proposal picker. An archived template is no longer the default. Proposals created from it are not affected. Returns the template; `404` `proposal_template_not_found`. Records an audit event.',
    })
    @ApiParam(TEMPLATE_PARAM)
    @Post(':id/archive')
    @RequirePermission('proposals.templates.manage')
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.archive(ctx, id);
    }

    @ApiOperation({
        summary: 'Restore an archived proposal template',
        description: 'Clears `archived_at` so the template is listed again. It does not become the default again; set `is_default` with an update if needed. Returns the template; `404` `proposal_template_not_found`. Records an audit event.',
    })
    @ApiParam(TEMPLATE_PARAM)
    @Post(':id/restore')
    @RequirePermission('proposals.templates.manage')
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.archive(ctx, id, true);
    }

    @Delete(':id')
    @RequirePermission('proposals.templates.manage')
    @ApiParam(TEMPLATE_PARAM)
    @ApiOperation({
        summary: 'Delete a proposal template',
        description: 'Moves the template to the Proposals trash, where it can be restored until the trash period ends; after that it is deleted for good with its version snapshots. Proposals created from it keep their content. `404` `proposal_template_not_found`.',
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.remove(ctx, id);
    }
}

