import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { ContractLibraryService } from './library.service';
import {
    ClauseVersionDto, CreateApprovalRuleDto, CreateContractClauseDto, CreateContractTemplateDto, CreateContractTypeDto, LibraryQuery, LibraryQuerySchema,
    TemplateVersionDto, UpdateApprovalRuleDto, UpdateContractClauseDto, UpdateContractTemplateDto, UpdateContractTypeDto,
} from './dto/library.dto';

const READ = 'contracts.contracts.read';

const TYPE_PARAM = { name: 'id', description: 'ID of the contract type (UUID).' };
const TEMPLATE_PARAM = { name: 'id', description: 'ID of the contract template (UUID).' };
const CLAUSE_PARAM = { name: 'id', description: 'ID of the library clause (UUID).' };
const RULE_PARAM = { name: 'id', description: 'ID of the contract approval rule (UUID).' };

@ApiTags('Contracts · Library')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtGuard, PermissionsGuard)
export class ContractLibraryController {
    constructor(private readonly library: ContractLibraryService) { }

    // Types
    @Get('contract-types') @RequirePermission(READ)
    @ApiOperation({
        summary: 'List contract types',
        description: 'Returns a paginated list of contract types, ordered by `sort_order` then name. `search` matches the name. Archived types are excluded unless `archived=true`, which returns only archived ones. Each type includes its default template and counts of contracts and templates that use it.',
    })
    listTypes(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(LibraryQuerySchema)) q: LibraryQuery) { return this.library.listTypes(ctx, q); }

    @Get('contract-types/:id') @RequirePermission(READ)
    @ApiParam(TYPE_PARAM)
    @ApiOperation({
        summary: 'Get a contract type',
        description: 'Returns one contract type with its defaults (renewal type, notice days, reminder windows, retention), required metadata, default approval workflow and default template. `404` `contract_type_not_found` when it does not exist. Use it to see which fields a contract of this type must have before a version can be submitted for approval.',
    })
    getType(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) { return this.library.getType(ctx, id); }

    @Post('contract-types') @RequirePermission('contracts.types.manage')
    @ApiOperation({
        summary: 'Create a contract type',
        description: [
            'Creates a contract type such as "Master services agreement" or "NDA". A URL-safe `slug` is derived from the name and made unique.',
            '',
            'A type supplies defaults to new contracts (template, renewal type, notice days), lists `required_metadata` that must be filled before a version can be submitted for approval, and holds the `approval_workflow` used when no approval rule matches.',
            '',
            'Errors: `404` `contract_template_not_found` for an unknown `default_template_id`. Records an audit event and publishes `contracts.type.created`.',
        ].join('\n'),
    })
    createType(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateContractTypeDto) { return this.library.createType(ctx, dto); }

    @Patch('contract-types/:id') @RequirePermission('contracts.types.manage')
    @ApiParam(TYPE_PARAM)
    @ApiOperation({
        summary: 'Update a contract type',
        description: 'Changes the fields you send. Existing contracts keep the values they were created with; new defaults apply to contracts created afterwards, while `required_metadata` and `approval_workflow` apply to the next approval submission. Errors: `404` `contract_type_not_found` or `contract_template_not_found`. Records an audit event.',
    })
    updateType(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateContractTypeDto) { return this.library.updateType(ctx, id, dto); }

    @Post('contract-types/:id/archive') @RequirePermission('contracts.types.manage')
    @ApiParam(TYPE_PARAM)
    @ApiOperation({
        summary: 'Archive a contract type',
        description: 'Sets `archived_at` so the type leaves the default type list. Contracts and templates that use it are not changed. Restore it at any time. Returns the updated type; `404` `contract_type_not_found` when it does not exist. Records an audit event.',
    })
    archiveType(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) { return this.library.archiveType(ctx, id, true); }

    @Post('contract-types/:id/restore') @RequirePermission('contracts.types.manage')
    @ApiParam(TYPE_PARAM)
    @ApiOperation({
        summary: 'Restore a contract type',
        description: 'Clears `archived_at` so the archived type is listed again and can be chosen for new contracts. Its defaults, required metadata and approval workflow are unchanged. Returns the updated type; `404` `contract_type_not_found` when it does not exist. Records an audit event.',
    })
    restoreType(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) { return this.library.archiveType(ctx, id, false); }

    // Templates
    @Get('contract-templates') @RequirePermission(READ)
    @ApiOperation({
        summary: 'List contract templates',
        description: 'Returns a paginated list of contract templates. Filter by `status` (`DRAFT`, `PUBLISHED`, `DEPRECATED`) and `type_id`; `search` matches the name. Sort with `order_by` on `name`, `created_at` or `updated_at` (default). Each template includes its type, its current version number and counts of versions and contracts.',
    })
    listTemplates(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(LibraryQuerySchema)) q: LibraryQuery) { return this.library.listTemplates(ctx, q); }

    @Get('contract-templates/:id') @RequirePermission(READ)
    @ApiParam(TEMPLATE_PARAM)
    @ApiOperation({
        summary: 'Get a contract template',
        description: 'Returns the template with its type, current (published) version and every version, newest first, including each version\'s sections, variables, signature blocks, required fields and conditional rules. `404` `contract_template_not_found` when it does not exist.',
    })
    getTemplate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) { return this.library.getTemplate(ctx, id); }

    @Post('contract-templates') @RequirePermission('contracts.templates.manage')
    @ApiOperation({
        summary: 'Create a contract template',
        description: [
            'Creates a template with its first version (version 1) and makes you the owner. The template is `DRAFT` unless `publish: true`, which publishes version 1 at once.',
            '',
            'Each section has a unique `key`, a title and a Markdown `body` with `{{placeholders}}`. A section can embed a library clause with `clause_key`: when the body is empty, new contracts get the current text of that clause.',
            '',
            'Errors: `400` `duplicate_section_key`; `400` `clause_not_found` for an unknown `clause_key`; `404` `contract_type_not_found`. Records an audit event and publishes `contracts.template.created`.',
        ].join('\n'),
    })
    createTemplate(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateContractTemplateDto) { return this.library.createTemplate(ctx, dto); }

    @Patch('contract-templates/:id') @RequirePermission('contracts.templates.manage')
    @ApiParam(TEMPLATE_PARAM)
    @ApiOperation({
        summary: 'Update a contract template',
        description: 'Changes the name, description, type or language of the template. The content lives in versions: add a version to change sections. Errors: `404` `contract_template_not_found` or `contract_type_not_found`. Returns the template. Records an audit event.',
    })
    updateTemplate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateContractTemplateDto) { return this.library.updateTemplate(ctx, id, dto); }

    @Post('contract-templates/:id/versions') @RequirePermission('contracts.templates.manage')
    @ApiParam(TEMPLATE_PARAM)
    @ApiOperation({
        summary: 'Add a contract template version',
        description: 'Adds a new immutable version with the next version number. It is not used for new contracts until you publish it, and existing contracts keep the template version they were created from. Returns the new version. Errors: `400` `duplicate_section_key` or `clause_not_found`. Records an audit event.',
    })
    addTemplateVersion(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TemplateVersionDto) { return this.library.addTemplateVersion(ctx, id, dto); }

    @Post('contract-templates/:id/versions/:versionId/publish') @RequirePermission('contracts.templates.manage')
    @ApiParam(TEMPLATE_PARAM) @ApiParam({ name: 'versionId', description: 'ID of the template version to publish (UUID).' })
    @ApiOperation({
        summary: 'Publish a contract template version',
        description: 'Makes this version the current one used for new contracts and sets the template status to `PUBLISHED` (this also undoes a deprecation). You can publish an older version to roll back. Returns the template. `404` `contract_template_version_not_found` when the version is not part of the template. Records an audit event and publishes `contracts.template.published`.',
    })
    publishTemplate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('versionId', ParseUUIDPipe) versionId: string) { return this.library.publishTemplateVersion(ctx, id, versionId); }

    @Post('contract-templates/:id/deprecate') @RequirePermission('contracts.templates.manage')
    @ApiParam(TEMPLATE_PARAM)
    @ApiOperation({
        summary: 'Deprecate a contract template',
        description: 'Sets the status to `DEPRECATED`. Creating a contract with this `template_id` then fails with `400` `template_deprecated`; existing contracts are not affected. Publishing a version again reactivates the template. `404` `contract_template_not_found` when it does not exist. Records an audit event.',
    })
    deprecateTemplate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) { return this.library.deprecateTemplate(ctx, id); }

    // Clauses
    @Get('contract-clauses') @RequirePermission(READ)
    @ApiOperation({
        summary: 'List library clauses',
        description: 'Returns a paginated list of reusable clauses. Filter by `status` (`DRAFT`, `ACTIVE`, `DEPRECATED`) and `category`; `search` matches name and key. Sort with `order_by` on `name` (default), `key`, `category` or `updated_at`. Each clause includes its current version text and the number of versions.',
    })
    listClauses(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(LibraryQuerySchema)) q: LibraryQuery) { return this.library.listClauses(ctx, q); }

    @Get('contract-clauses/:id') @RequirePermission(READ)
    @ApiParam(CLAUSE_PARAM)
    @ApiOperation({
        summary: 'Get a library clause',
        description: 'Returns the clause with its current version and every version of its text, newest first. `404` `contract_clause_not_found` when it does not exist. To see which contracts embed the clause before you change it, use the clause usage endpoint.',
    })
    getClause(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) { return this.library.getClause(ctx, id); }

    @Get('contract-clauses/:id/usage') @RequirePermission(READ)
    @ApiParam(CLAUSE_PARAM)
    @ApiOperation({
        summary: 'List contracts that use a clause',
        description: 'Returns up to 200 contract sections that embed any version of this clause, from the contracts you can read (your `contracts.contracts.read` scope; none without it), with the clause version number, the contract version (label, status) and the contract (number, title, status). Use it to judge the impact of changing a clause. The response is `{ clause_id, count, sections }`.',
    })
    clauseUsage(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) { return this.library.clauseUsage(ctx, id); }

    @Post('contract-clauses') @RequirePermission('contracts.clauses.manage')
    @ApiOperation({
        summary: 'Create a library clause',
        description: 'Creates a reusable clause with its first text version and makes you the owner. The `key` is how templates embed it (`clause_key`) and must be unique in the organization. Status defaults to `ACTIVE`; active clauses are also given to the AI review as the approved standard clauses. Errors: `409` `clause_key_taken`. Records an audit event and publishes `contracts.clause.created`.',
    })
    createClause(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateContractClauseDto) { return this.library.createClause(ctx, dto); }

    @Patch('contract-clauses/:id') @RequirePermission('contracts.clauses.manage')
    @ApiParam(CLAUSE_PARAM)
    @ApiOperation({
        summary: 'Update a library clause',
        description: 'Changes the name, category, description, status or usage restrictions. Setting `status` to `DEPRECATED` stamps `deprecated_at`; any other status clears it. The text is not changed here: add a clause version for that. Returns the clause; `404` `contract_clause_not_found`. Records an audit event.',
    })
    updateClause(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateContractClauseDto) { return this.library.updateClause(ctx, id, dto); }

    @Post('contract-clauses/:id/versions') @RequirePermission('contracts.clauses.manage')
    @ApiParam(CLAUSE_PARAM)
    @ApiOperation({
        summary: 'Add a clause text version',
        description: 'Saves new clause text as the next version and makes it current, so new contracts and templates get it from now on. Contracts that already embed the clause keep the exact version they used. Returns the clause. Records an audit event.',
    })
    addClauseVersion(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ClauseVersionDto) { return this.library.addClauseVersion(ctx, id, dto); }

    // Approval rules
    @Get('contract-approval-rules') @RequirePermission('contracts.approval_rules.manage')
    @ApiOperation({
        summary: 'List contract approval rules',
        description: 'Returns every contract approval rule of the organization, ordered by `priority` (lowest first) then name, with its conditions, steps and `enabled` flag. Disabled rules are included. Not paginated. Use the approval preview of a contract version to see which rules would apply to it.',
    })
    listRules(@CurrentOrg() ctx: OrgContext) { return this.library.listRules(ctx); }

    @Post('contract-approval-rules') @RequirePermission('contracts.approval_rules.manage')
    @ApiOperation({
        summary: 'Create a contract approval rule',
        description: [
            'Creates a rule that decides who must approve a contract version before it can be sent for signature. When a version is submitted, every enabled rule whose conditions all match the contract adds its steps; steps with the same number run in parallel, lower numbers first. When no rule matches, the contract type workflow applies, and with no steps at all the version is approved at once.',
            '',
            'Conditions compare contract facts (`total_value`, `type_id`, `risk_level`, `term_months` and so on) with an operator. Each step names an approver: a member (`membership_id`) or a team (`team_id`, resolved to its lead). Priority defaults to 0 and `enabled` to `true`.',
            '',
            'Errors: `400` `approver_not_found` or `approver_required`. Records an audit event.',
        ].join('\n'),
    })
    createRule(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateApprovalRuleDto) { return this.library.createRule(ctx, dto); }

    @Patch('contract-approval-rules/:id') @RequirePermission('contracts.approval_rules.manage')
    @ApiParam(RULE_PARAM)
    @ApiOperation({
        summary: 'Update a contract approval rule',
        description: 'Changes the fields you send; `conditions` and `steps` are replaced as a whole. Versions already submitted keep their approval steps; the change applies to the next submission. Errors: `404` `contract_approval_rule_not_found`; `400` `approver_not_found` or `approver_required`. Records an audit event with before and after values.',
    })
    updateRule(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateApprovalRuleDto) { return this.library.updateRule(ctx, id, dto); }

    @Delete('contract-approval-rules/:id') @RequirePermission('contracts.approval_rules.manage')
    @ApiParam(RULE_PARAM)
    @ApiOperation({
        summary: 'Delete a contract approval rule',
        description: 'Deletes the rule permanently (it does not go to the trash). Approval steps it already created on submitted versions stay. Returns `{ success: true }`; `404` `contract_approval_rule_not_found`. Records an audit event. To pause a rule instead, set `enabled: false`.',
    })
    deleteRule(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) { return this.library.deleteRule(ctx, id); }
}
