import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { ContractAiService, DecideFindingDto, DecideFindingSchema, FindingQuery, FindingQuerySchema, ReviewExtractionDto, ReviewExtractionSchema } from './contract-ai.service';

const READ = 'contracts.contracts.read';
const REVIEW = 'contracts.contracts.review';

const CONTRACT_PARAM = { name: 'id', description: 'ID of the contract (UUID).' };
const VERSION_PARAM = { name: 'vid', description: 'ID of the contract version (UUID). It must belong to the contract.' };

/** AI review findings and obligation extraction (organization OpenAI key; humans decide). */
@ApiTags('Contracts · AI')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtGuard, PermissionsGuard)
export class ContractAiController {
    constructor(private readonly ai: ContractAiService) { }

    @Get('contract-ai/status') @RequirePermission(READ)
    @ApiOperation({
        summary: 'Check AI availability for contracts',
        description: [
            'Tells you whether the organization has an active OpenAI connection, which the AI review and obligation extraction endpoints need. The response is `{ configured: boolean }`.',
            '',
            'Call it before offering AI actions: when `configured` is `false`, the AI endpoints answer with `available: false` instead of running.',
        ].join('\n'),
    })
    status(@CurrentOrg() ctx: OrgContext) { return this.ai.status(ctx); }

    @Post('contracts/:id/versions/:vid/ai/review') @RequirePermission(REVIEW)
    @ApiParam(CONTRACT_PARAM) @ApiParam(VERSION_PARAM)
    @ApiOperation({
        summary: 'Run an AI review of a contract version',
        description: [
            "Sends the version text to the organization's own OpenAI connection and stores the result as findings that point at sections, plus an explainable risk score on the contract. The AI never edits the contract text; people accept or dismiss each finding.",
            '',
            '- Findings cover missing clauses, conflicting dates, unusual payment terms, liability and termination differences, scope inconsistencies, renewal provisions and non-standard clauses. Each has a `kind`, `severity`, `message`, `recommendation` and `confidence` (0–1).',
            '- A new run replaces the still-open findings of this version. Accepted and dismissed findings are kept.',
            '- The contract gets `risk_score` (0–100), `risk_level` and `risk_factors`. The `risk` object in the response is `null` unless you hold `contracts.confidential_terms.read`.',
            '',
            'When AI is not configured or the provider fails, the response is `{ available: false, reason, message }` and nothing changes. On success it returns `available: true`, `run_id`, `model`, a `disclaimer` and the version findings.',
            '',
            'Errors: `404` `contract_version_not_found`; `400` `contract_version_empty` when the version has no text. Records an audit event and publishes `contracts.ai_review.completed`.',
        ].join('\n'),
    })
    review(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('vid', ParseUUIDPipe) vid: string) { return this.ai.review(ctx, id, vid); }

    @Get('contracts/:id/versions/:vid/ai/findings') @RequirePermission(READ)
    @ApiParam(CONTRACT_PARAM) @ApiParam(VERSION_PARAM)
    @ApiOperation({
        summary: 'List AI findings of a contract version',
        description: [
            'Returns the AI review findings of one version, from every run. Open findings come first, ordered by severity (`CRITICAL` to `LOW`).',
            '',
            'Filter by `status`, `severity` or `kind`. Each finding includes the section it points at (`section`, or `null` for a missing clause), who reviewed it, its `confidence` as a number and a `disclaimer` noting that it is not legal advice.',
        ].join('\n'),
    })
    findings(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('vid', ParseUUIDPipe) vid: string, @Query(new ZodValidationPipe(FindingQuerySchema)) q: FindingQuery) { return this.ai.findings(ctx, id, vid, q); }

    @Patch('contracts/:id/ai/findings/:fid') @RequirePermission(REVIEW)
    @ApiParam(CONTRACT_PARAM) @ApiParam({ name: 'fid', description: 'ID of the AI finding (UUID).' })
    @ApiOperation({
        summary: 'Accept or dismiss an AI finding',
        description: [
            'Records your decision on one finding: `ACCEPTED` or `DISMISSED`. The finding stores who decided and when, and the optional `resolution_note`. Accepting a finding does not change the contract text; edit a draft version for that.',
            '',
            'Errors: `400` `resolution_note_required` when you dismiss without a note; `404` `finding_not_found`. Records an audit event with the before and after status.',
        ].join('\n'),
    })
    decide(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('fid', ParseUUIDPipe) fid: string, @Body(new ZodValidationPipe(DecideFindingSchema)) dto: DecideFindingDto) { return this.ai.decideFinding(ctx, id, fid, dto); }

    @Post('contracts/:id/versions/:vid/ai/extract-obligations') @RequirePermission(REVIEW)
    @ApiParam(CONTRACT_PARAM) @ApiParam(VERSION_PARAM)
    @ApiOperation({
        summary: 'Extract obligation suggestions with AI',
        description: [
            "Reads the version text with the organization's OpenAI connection and creates obligation suggestions (deliverables, payments, reporting, renewal notices, SLAs, security reviews, customer approvals). Suggestions are stored with `is_ai_extracted: true` and `review_state: PENDING_REVIEW`; they do not appear in the obligations list until someone confirms them.",
            '',
            'A due date is set only when the text states one. The responsible party is matched to the contract party of the `AGENCY` or `CUSTOMER` side when the AI can tell. Running it again replaces the previous unreviewed suggestions; confirmed and rejected ones stay.',
            '',
            'When AI is not configured or the provider fails, the response is `{ available: false, reason, message }`. On success it returns `run_id`, `model`, a `disclaimer` and the pending `suggestions`. Errors: `404` `contract_version_not_found`; `400` `contract_version_empty`. Records an audit event and publishes `contracts.ai_extraction.completed`.',
        ].join('\n'),
    })
    extract(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('vid', ParseUUIDPipe) vid: string) { return this.ai.extractObligations(ctx, id, vid); }

    @Get('contracts/:id/ai/obligation-suggestions') @RequirePermission(READ)
    @ApiParam(CONTRACT_PARAM)
    @ApiOperation({
        summary: 'List AI obligation suggestions',
        description: 'Returns the AI-extracted obligations of the contract that still wait for review (`review_state: PENDING_REVIEW`), highest `extraction_confidence` first. Each suggestion includes the source section with its text so a reviewer can check the wording. Confirm or reject each suggestion with the extraction review endpoint; confirmed ones become regular obligations.',
    })
    suggestions(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) { return this.ai.suggestions(ctx, id); }

    @Post('contracts/:id/ai/obligation-suggestions/:oid/review') @RequirePermission('contracts.obligations.manage')
    @ApiParam(CONTRACT_PARAM) @ApiParam({ name: 'oid', description: 'ID of the suggested obligation (UUID).' })
    @ApiOperation({
        summary: 'Confirm or reject an AI obligation suggestion',
        description: [
            'Turns a suggestion into a tracked obligation or discards it.',
            '',
            '- `CONFIRM` sets `review_state: CONFIRMED`. You can correct `title`, `type`, `due_date`, `frequency` and `responsible_membership_id` in the same request. The obligation then appears in the obligations list and publishes `contracts.obligation.created`.',
            '- `REJECT` sets `review_state: REJECTED` and the status to `CANCELLED`.',
            '',
            'Errors: `404` `obligation_not_found` or `membership_not_found`; `409` `extraction_already_reviewed` when the suggestion was already decided. Records an audit event with the before and after values.',
        ].join('\n'),
    })
    reviewExtraction(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('oid', ParseUUIDPipe) oid: string, @Body(new ZodValidationPipe(ReviewExtractionSchema)) dto: ReviewExtractionDto) { return this.ai.reviewExtraction(ctx, id, oid, dto); }
}
