import { BadRequestException, Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { ContractsService } from './contracts.service';
import { ContractAnalyticsService } from './contract-analytics.service';
import {
    AmendContractDto, ContractQuery, ContractQuerySchema, CreateContractDto, LinkProjectDto, RenewContractDto, RenewalDecisionDto, RenewalsQuery, RenewalsQuerySchema, SetPartiesDto,
    TerminateContractDto, UpdateContractDto,
} from './dto/contract.dto';
import { ContractAnalyticsQuery, ContractAnalyticsQuerySchema } from './dto/contract-analytics-query.schema';

const READ = 'contracts.contracts.read';

const ID_PARAM = { name: 'id', description: 'ID of the contract (UUID).' };

/** Contract records. Static routes (dashboard, renewals) are declared before `:id`. */
@ApiTags('Contracts')
@ApiBearerAuth()
@Controller('contracts')
@UseGuards(JwtGuard, PermissionsGuard)
export class ContractsController {
    constructor(
        private readonly contracts: ContractsService,
        private readonly analyticsService: ContractAnalyticsService,
    ) { }

    @Get('dashboard') @RequirePermission(READ)
    @ApiOperation({
        summary: 'Get the contracts dashboard',
        description: [
            'Returns the headline numbers for the contracts you can see (archived contracts excluded):',
            '',
            '- `by_status` and `total`: contract counts per status.',
            '- `expiring`: signed or active contracts whose end date falls within 30, 60 and 90 days.',
            '- `pending_signature`: signature requests still in progress.',
            '- `obligations`: open obligations and overdue ones (due date passed).',
            '- `value`: total and recurring value of live contracts, or `null` without `contracts.confidential_terms.read`.',
            '- `recent`: the 8 most recently updated contracts; `notice_deadlines`: up to 8 live contracts whose notice deadline falls within 45 days.',
            '',
            'Contracts outside your scope are not counted. Commercial fields in the contract lists are blanked without `contracts.confidential_terms.read`.',
        ].join('\n'),
    })
    dashboard(@CurrentOrg() ctx: OrgContext) { return this.contracts.dashboard(ctx); }

    @Get('analytics') @RequirePermission(READ)
    @ApiOperation({
        summary: 'Get contract analytics',
        description: [
            'Returns contract analytics for a date range (default: the last 365 days), counted over the contracts you can see.',
            '',
            '- `kpis`: median cycle time (draft to signature), median approval time, median signature turnaround, contracts signed in range, renewal rate of contracts that ended in range, overdue obligations, active count and value.',
            '- `cycle_by_stage`: median days per stage. `by_status`, `by_type`: counts and values. `signed_per_month`: the 12 months up to `to`.',
            '- `risk`: live contracts per risk level. `renewals_pipeline`: live contracts due for renewal in 0–30, 31–90, 91–180 and 181–365 days.',
            '- `slowest_in_flight`: up to 8 unsigned contracts that have not changed for the longest time.',
            '',
            'Monetary values are returned only with `contracts.confidential_terms.read`; otherwise they are `null` and `values_visible` is `false`.',
        ].join('\n'),
    })
    analytics(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ContractAnalyticsQuerySchema)) q: ContractAnalyticsQuery) { return this.analyticsService.analytics(ctx, q); }

    @Get('renewals') @RequirePermission(READ)
    @ApiOperation({
        summary: 'List upcoming contract renewals',
        description: [
            'Lists signed or active contracts (`ACTIVE`, `EXPIRING`, `FULLY_SIGNED`) with an end date, renewal date, notice deadline or expiration date between 30 days ago and `within_days` from today (default 90). Archived contracts are excluded. `search` (title or number) narrows this list further; it never widens the date window or your scope.',
            '',
            'Results are sorted by notice deadline, then end date. Each item adds `days_to_end` (days until the end or expiration date, negative when passed) and `latest_decision` (the most recent renew or do-not-renew decision). Commercial fields are blanked without `contracts.confidential_terms.read`.',
        ].join('\n'),
    })
    renewals(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(RenewalsQuerySchema)) q: RenewalsQuery) { return this.contracts.renewals(ctx, q); }

    @Get('lookups/:kind') @RequireAnyPermission('contracts.contracts.create', 'contracts.contracts.update', 'contracts.obligations.manage')
    @ApiParam({ name: 'kind', description: 'What to look up: `members`, `companies`, `contacts` or `projects`.', enum: ['members', 'companies', 'contacts', 'projects'] })
    @ApiQuery({ name: 'search', required: false, description: 'Case-insensitive text to match: name or email for members and contacts, name for companies and projects.', schema: { type: 'string' } })
    @ApiQuery({ name: 'company_id', required: false, description: 'With `kind=contacts`: only contacts of this CRM company (UUID).', schema: { type: 'string', format: 'uuid' } })
    @ApiOperation({
        summary: 'Look up records for contract forms',
        description: [
            'Returns up to 20 options for contract pickers (owner, customer, signatories, linked projects) as `{ data: [{ id, label, ... }] }`. Only active members and non-archived companies, contacts and projects are returned, with minimal fields (members add `email`, `sub` = job title and `person` (name, email, profile photo URL) for the avatar; companies add `sub` = legal name and `currency`; contacts add `email` and `company_id`; projects add `sub` = code).',
            '',
            'Errors: `400` `unknown_lookup` for any other `kind`.',
        ].join('\n'),
    })
    lookup(@CurrentOrg() ctx: OrgContext, @Param('kind') kind: string, @Query('search') search?: string, @Query('company_id') companyId?: string) {
        if (!['members', 'companies', 'contacts', 'projects'].includes(kind)) throw new BadRequestException({ message: 'Unknown lookup', code: 'unknown_lookup' });
        return this.contracts.lookup(ctx, kind as 'members', search, companyId);
    }

    @Get() @RequirePermission(READ)
    @ApiOperation({
        summary: 'List contracts',
        description: [
            'Returns a paginated list of contracts. `search` matches title, number and customer company name. Filter by `status` (comma-separated), type, customer, owner, lineage (`relation_kind`, `parent_contract_id`), source proposal or `expiring_within_days`. Archived contracts are excluded unless `archived=true`, which returns only archived ones.',
            '',
            'Sort with `order_by` on `created_at` (default), `updated_at`, `title`, `number`, `end_date`, `total_value` or `status`. Each item includes the type, customer company, owner, current version and counts of obligations, signature requests and child contracts.',
            '',
            '**Visibility.** With organization-wide access you see every contract; otherwise you see contracts you own plus those in your branches, customers, projects or explicitly shared with you. Without `contracts.confidential_terms.read`, `total_value`, `one_time_value`, `recurring_value`, `payment_terms`, `billing_frequency` and the risk fields are `null` and `confidential_hidden` is `true`.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ContractQuerySchema)) q: ContractQuery) { return this.contracts.findAll(ctx, q); }

    @Get(':id') @RequirePermission(READ)
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Get a contract',
        description: [
            'Returns one contract with everything needed to show it: parties with their signatories, linked projects, all versions (newest first, without section text), the source template and proposal, lineage (`parent`, `children`, `superseded_by`), the termination record and the 5 latest renewal decisions.',
            '',
            'Use the version endpoint for the text of a version. Commercial fields are blanked without `contracts.confidential_terms.read`. Answers `404` `contract_not_found` when the contract does not exist or is outside your scope.',
        ].join('\n'),
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) { return this.contracts.findOne(ctx, id); }

    @Get(':id/history') @RequirePermission(READ)
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Get the history of a contract',
        description: 'Returns one timeline, newest first, that merges the audit events of the contract (up to 200: who did what, through which channel, with metadata) and the signature events of its signature requests (up to 200: sent, viewed, signed, declined and so on). Each item has `kind` (`audit` or `signature`), `type`, `at` and `actor`.',
    })
    history(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) { return this.contracts.history(ctx, id); }

    @Post() @RequirePermission('contracts.contracts.create')
    @ApiOperation({
        summary: 'Create a contract',
        description: [
            'Creates a `DRAFT` contract with a number from the organization numbering sequence and a first draft version `v0.1`. You become the owner unless you pass `owner_membership_id`.',
            '',
            "**Text.** The first version's sections come from, in this order: the template (`template_id`, or the default template of `type_id`), the customer-visible sections of an accepted proposal version (`proposal_version_id`), or a standard set of sections. `{{variables}}` such as `{{contract.start_date}}` or `{{customer.name}}` are filled from the contract, and `variables` adds or overrides values.",
            '',
            '**Defaults.** Language: given, else the language of the proposal it comes from, else the template language, else `en`; it sets the wording of the PDF, the signing page and every signing email. Currency: given, else the customer company currency, else the organization default. Parties: given, else the agency plus the primary company; blank registration numbers, VAT numbers and addresses are filled from the organization profile (agency) or the party\'s CRM company. Renewal type and notice days default from the contract type; the notice deadline is computed from `end_date` and `notice_days` when not given.',
            '',
            'Errors: `404` `reference_not_found` for an unknown type, company, owner, branch, proposal, project or party reference; `404` `contract_template_not_found`; `400` `template_deprecated`; `404` `proposal_version_not_found`. Records an audit event and publishes `contracts.contract.created`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateContractDto) { return this.contracts.create(ctx, dto); }

    @Patch(':id') @RequirePermission('contracts.contracts.update')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Update a contract',
        description: [
            'Changes contract metadata: title, type, owner, customer, dates, renewal terms and commercial values. Only the fields you send change. To change the text, save the sections of a draft version; to change parties, replace them.',
            '',
            'Changing `end_date` or `notice_days` recomputes `notice_deadline` unless you send one.',
            '',
            'Errors: `409` `contract_closed` for terminated, expired, cancelled, archived or superseded contracts; `400` `confidential_terms_forbidden` when you send a value or payment field without `contracts.confidential_terms.read`; `404` `reference_not_found`. Records an audit event with before and after values and publishes `contracts.contract.updated` (and `contracts.contract.owner_changed` when the owner changes).',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateContractDto) { return this.contracts.update(ctx, id, dto); }

    @Put(':id/parties') @RequirePermission('contracts.contracts.update')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Replace the parties of a contract',
        description: [
            'Replaces all parties and their signatories with the list you send, in that order. Required signatories (`is_required`, default `true`) become the default signers when you send the contract for signature. Blank `registration_number`, `vat_number` and `address` are filled from the organization profile for the `AGENCY` party and from the CRM company (`company_id`, else the company of a contact signatory) for the others.',
            '',
            'Errors: `409` `parties_locked` while a signature request is in progress, after the contract is fully signed or active, or once it is closed (create an amendment instead); `404` `reference_not_found` when a party company, member or contact is unknown. Records an audit event and publishes `contracts.contract.parties_updated`.',
        ].join('\n'),
    })
    setParties(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SetPartiesDto) { return this.contracts.setParties(ctx, id, dto); }

    @Post(':id/projects') @RequirePermission('contracts.contracts.update')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Link a project to a contract',
        description: 'Links a project with a `role` (`primary`, `sow` or `related`, default `related`). Linking a project that is already linked only updates its role. Members whose scope includes the project can then see the contract. Returns `{ success: true }`; `404` `project_not_found` for an unknown project. Records an audit event and publishes `contracts.contract.project_linked`.',
    })
    linkProject(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: LinkProjectDto) { return this.contracts.linkProject(ctx, id, dto); }

    @Delete(':id/projects/:projectId') @RequirePermission('contracts.contracts.update')
    @ApiParam(ID_PARAM) @ApiParam({ name: 'projectId', description: 'ID of the linked project (UUID).' })
    @ApiOperation({
        summary: 'Unlink a project from a contract',
        description: 'Removes the link between the contract and the project; the project itself is not changed. Returns `{ success: true }`; `404` `project_link_not_found` when the project is not linked. Use it when a project was linked by mistake or has moved to another contract. Records an audit event.',
    })
    unlinkProject(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('projectId', ParseUUIDPipe) projectId: string) { return this.contracts.unlinkProject(ctx, id, projectId); }

    @Post(':id/archive') @RequirePermission('contracts.contracts.archive')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Archive a contract',
        description: 'Sets `archived_at` so the contract leaves the default list, dashboard, renewals and analytics. Nothing else changes and the contract stays available with `archived=true`; restore it at any time. Use this for signed contracts, which cannot be deleted. Records an audit event and publishes `contracts.contract.archived`.',
    })
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) { return this.contracts.archive(ctx, id, true); }

    @Post(':id/restore') @RequirePermission('contracts.contracts.archive')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Restore an archived contract',
        description: 'Clears `archived_at` so the contract is back in the default list, dashboard and analytics. Records an audit event and publishes `contracts.contract.restored`. To bring back a contract from the trash, use the trash endpoints instead. The status, versions and signatures of the contract are not changed by archiving or restoring.',
    })
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) { return this.contracts.archive(ctx, id, false); }

    @Delete(':id') @RequirePermission('contracts.contracts.delete')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Delete a draft contract',
        description: [
            'Moves the contract to the Contracts trash, where it can be restored until the trash period ends; after that it is deleted for good with its versions, parties, project links and obligations.',
            '',
            '`DRAFT` contracts that were never sent for signature can always be deleted. Anything else is a legal record (04 §84): it can only be deleted once it is closed (terminated, expired or cancelled) and the `retention_days` of its contract type have passed since it closed. Otherwise `409` `contract_not_deletable` (still live, or its type has no retention period: archive it instead), `409` `contract_retained` with `retained_until`, or `409` `contract_in_lineage` when amendments, renewals or a superseded agreement refer to it.',
        ].join('\n'),
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) { return this.contracts.remove(ctx, id); }

    @Post(':id/renewal-decision') @RequirePermission('contracts.contracts.renew')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Record a renewal decision',
        description: 'Records whether the contract will be renewed (`RENEW`) or not (`DO_NOT_RENEW`), with an optional reason. The decision is history only: it does not create the renewal contract or change the status. Returns the decision record. Records an audit event and publishes `contracts.contract.renewal_decided`.',
    })
    renewalDecision(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RenewalDecisionDto) { return this.contracts.renewalDecision(ctx, id, dto); }

    @Post(':id/renewals') @RequirePermission('contracts.contracts.renew')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Create a renewal contract',
        description: [
            'Creates a new `DRAFT` contract with `relation_kind: RENEWAL` linked to this one. It copies the parties, the text of the signed (or current) version, the type, customer, owner, projects and commercial terms.',
            '',
            "The term starts on `effective_date` (default: the day after the current end date, or today) and lasts `term_months` (default: the contract renewal term, else 12). Adjust the value with `value_change_type` `percent` or `amount` and `value_change`. A `RENEW` decision is recorded automatically. When the renewal is fully signed, this contract becomes `RENEWED` and points to it.",
            '',
            'Only `ACTIVE`, `EXPIRING`, `FULLY_SIGNED` or `EXPIRED` contracts can be renewed: `409` `contract_not_renewable` otherwise. Returns the new contract. Records audit events and publishes `contracts.contract.renewal_created`.',
        ].join('\n'),
    })
    renew(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RenewContractDto) { return this.contracts.renew(ctx, id, dto); }

    @Post(':id/amendments') @RequirePermission('contracts.contracts.amend')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Create an amendment, change order or SOW',
        description: [
            'Creates a child `DRAFT` contract of `kind` `AMENDMENT`, `CHANGE_ORDER` or `SOW` that starts from the text of the signed (or current) version. The signed contract itself never changes.',
            '',
            '`changes` are applied in order by `section_key`: `replace` swaps the title and text of an existing section, `remove` drops it, and `add` (or `replace` on a missing key) appends a new section. Children are numbered per kind (`relation_sequence`), and the default title is "<parent title> — Amendment 2" and so on. `value_delta` becomes the child total value (negative values become 0).',
            '',
            'Only `ACTIVE`, `EXPIRING` or `FULLY_SIGNED` contracts can be amended: `409` `contract_not_amendable` otherwise (edit the draft instead). Returns the new contract. Records audit events and publishes `contracts.contract.amendment_created`.',
        ].join('\n'),
    })
    amend(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AmendContractDto) { return this.contracts.amend(ctx, id, dto); }

    @Post(':id/terminate') @RequirePermission('contracts.contracts.terminate')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Terminate a contract',
        description: [
            'Records a termination (type, reason, requesting party, notice and effective dates). The signed document is never changed.',
            '',
            '- The contract `termination_date` is set to `effective_date`. When that date is today or earlier, the status becomes `TERMINATED` at once; a later date is applied by the daily contract job on that day (audit `contract.termination_effective`, event `contracts.contract.termination_effective`).',
            '- `close_obligations` decides what happens to open obligations: `keep` (default), `waive` (status `WAIVED`) or `cancel` (status `CANCELLED`).',
            '- Any signature request still in progress is cancelled.',
            '',
            'Errors: `409` `contract_closed` when the contract is already closed; `409` `termination_exists` when a termination is already recorded; `400` `party_not_found` when `requesting_party_id` is not a party of this contract. Returns the updated contract. Records an audit event and publishes `contracts.contract.terminated`.',
        ].join('\n'),
    })
    terminate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TerminateContractDto) { return this.contracts.terminate(ctx, id, dto); }
}
