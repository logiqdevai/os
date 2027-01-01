import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { ContractsService } from './contracts/contracts.service';
import { ContractVersionsService } from './versions/versions.service';
import { ContractObligationsService } from './obligations/obligations.service';
import { SignaturesService } from './signatures/signatures.service';
import { ContractLibraryService } from './library/library.service';
import { ContractQuerySchema, CreateContractSchema, RenewalsQuerySchema, TerminateContractSchema, UpdateContractSchema } from './contracts/dto/contract.dto';
import { ApprovalDecisionSchema, SubmitApprovalSchema } from './versions/dto/version.dto';
import { CreateObligationSchema, ObligationQuerySchema } from './obligations/dto/obligation.dto';
import { ResendSignatureSchema, SendSignatureSchema, SignatureRequestQuerySchema } from './signatures/dto/signature.dto';
import { LibraryQuerySchema } from './library/dto/library.dto';
import { ContractAnalyticsService } from './contracts/contract-analytics.service';
import { ContractAiService } from './ai/contract-ai.service';
import { DecideFindingSchema, ReviewExtractionSchema } from './ai/dto/contract-ai.dto';
import { ContractAnalyticsQuerySchema } from './contracts/dto/contract-analytics-query.schema';
import { idInput } from '@/core/mcp/mcp.schemas';

const M = ModuleKey.CONTRACTS;

/** MCP adapters for 04 Contracts — same service methods and validation as REST. */
@Injectable()
export class ContractsMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly contracts: ContractsService,
        private readonly versions: ContractVersionsService,
        private readonly obligations: ContractObligationsService,
        private readonly signatures: SignaturesService,
        private readonly library: ContractLibraryService,
        private readonly analyticsService: ContractAnalyticsService,
        private readonly ai: ContractAiService,
    ) { }

    onModuleInit() {
        this.registry.registerMany([
            { name: 'contracts_contracts_list', description: 'List contracts (filter by status, type, customer, owner, expiring window; search by title/number/customer).', permission: 'contracts.contracts.read', module: M, resource_type: 'contract', input: ContractQuerySchema, handler: (ctx, a) => this.contracts.findAll(ctx, a) },
            { name: 'contracts_contracts_get', description: 'Get one contract with parties, versions, lineage and termination.', permission: 'contracts.contracts.read', module: M, resource_type: 'contract', input: idInput, handler: (ctx, a) => this.contracts.findOne(ctx, a.id) },
            { name: 'contracts_dashboard_get', description: 'Contract portfolio summary: counts per status, expiring windows, pending signatures, obligations.', permission: 'contracts.contracts.read', module: M, resource_type: 'contract', input: z.object({}), handler: (ctx) => this.contracts.dashboard(ctx) },
            { name: 'contracts_analytics_read', description: 'Contract analytics: value by status and type (values only with confidential-terms access), cycle / approval / signature times, renewal rate, renewals pipeline, risk, slowest in flight. Dates YYYY-MM-DD (default last 12 months).', permission: 'contracts.contracts.read', module: M, resource_type: 'contract', input: ContractAnalyticsQuerySchema, handler: (ctx, a) => this.analyticsService.analytics(ctx, a) },
            { name: 'contracts_renewals_list', description: 'Contracts with end, renewal or notice dates inside the next N days.', permission: 'contracts.contracts.read', module: M, resource_type: 'contract', input: RenewalsQuerySchema, handler: (ctx, a) => this.contracts.renewals(ctx, a) },
            { name: 'contracts_contracts_create', description: 'Create a draft contract (optionally from a template).', permission: 'contracts.contracts.create', module: M, resource_type: 'contract', input: CreateContractSchema, handler: (ctx, a) => this.contracts.create(ctx, a) },
            { name: 'contracts_contracts_update', description: 'Update contract metadata (dates, renewal, owner, value).', permission: 'contracts.contracts.update', module: M, resource_type: 'contract', input: UpdateContractSchema, handler: (ctx, { idInput: cid, ...dto }) => this.contracts.update(ctx, cid, dto) },
            { name: 'contracts_contracts_submit_for_approval', description: 'Submit the current version for approval (rules decide the approvers).', permission: 'contracts.contracts.update', module: M, resource_type: 'contract', input: SubmitApprovalSchema, handler: (ctx, a) => this.versions.submitForApproval(ctx, a.contract_id, a.version_id, { comment: a.comment }) },
            { name: 'contracts_contracts_approve', description: 'Approve or reject an approval step assigned to the caller.', permission: 'contracts.contracts.approve', module: M, resource_type: 'contract', sensitive: true, input: ApprovalDecisionSchema, handler: (ctx, a) => this.versions.decideApproval(ctx, a.contract_id, a.approval_id, { decision: a.decision, comment: a.comment }) },
            { name: 'contracts_contracts_terminate', description: 'Terminate a contract (records the termination; never alters the signed document).', permission: 'contracts.contracts.terminate', module: M, resource_type: 'contract', sensitive: true, input: TerminateContractSchema, handler: (ctx, { idInput: cid, ...dto }) => this.contracts.terminate(ctx, cid, dto) },
            { name: 'contracts_contracts_delete', description: 'Move a draft contract that was never sent for signature to the Contracts trash (restorable with contracts_trash_restore until the trash period ends).', permission: 'contracts.contracts.delete', module: M, resource_type: 'contract', sensitive: true, input: idInput, handler: (ctx, a) => this.contracts.remove(ctx, a.id) },
            { name: 'contracts_signatures_send', description: 'Send the approved current version for e-signature to the contract signatories.', permission: 'contracts.signatures.send', module: M, resource_type: 'signature_request', sensitive: true, input: SendSignatureSchema, handler: (ctx, a) => this.signatures.create(ctx, a.contract_id, a.version_id, { signing_order: a.signing_order, message: a.message, expires_in_days: a.expires_in_days }) },
            { name: 'contracts_signatures_resend', description: 'Resend a signature request to the signers whose turn it is (or the given signer_ids among them) with an optional message. Issues new signing links; old links stop working.', permission: 'contracts.signatures.send', module: M, resource_type: 'signature_request', sensitive: true, input: ResendSignatureSchema, handler: (ctx, { idInput: rid, ...dto }) => this.signatures.resend(ctx, rid, dto) },
            { name: 'contracts_signatures_list', description: 'List signature requests and their status.', permission: 'contracts.signatures.read', module: M, resource_type: 'signature_request', input: SignatureRequestQuerySchema, handler: (ctx, a) => this.signatures.findAll(ctx, a) },
            { name: 'contracts_obligations_list', description: 'List contract obligations (overdue, due soon, mine).', permission: 'contracts.contracts.read', module: M, resource_type: 'contract_obligation', input: ObligationQuerySchema, handler: (ctx, a) => this.obligations.findAll(ctx, a) },
            { name: 'contracts_obligations_create', description: 'Create an obligation on a contract.', permission: 'contracts.obligations.manage', module: M, resource_type: 'contract_obligation', input: CreateObligationSchema, handler: (ctx, a) => this.obligations.create(ctx, a) },
            { name: 'contracts_ai_review', description: 'Run an AI review of a contract version with the organization AI key (OpenAI or Anthropic): returns findings (risky / missing / non-standard clauses) and a risk score. Recommendations only; never edits the text.', permission: 'contracts.contracts.review', module: M, resource_type: 'contract', input: z.object({ contract_id: z.string().uuid(), version_id: z.string().uuid() }), handler: (ctx, a) => this.ai.review(ctx, a.contract_id, a.version_id) },
            { name: 'contracts_ai_findings_decide', description: 'Accept or dismiss an AI review finding (dismiss needs resolution_note).', permission: 'contracts.contracts.review', module: M, resource_type: 'contract', sensitive: true, input: DecideFindingSchema.extend({ contract_id: z.string().uuid(), finding_id: z.string().uuid() }), handler: (ctx, { contract_id, finding_id, ...dto }) => this.ai.decideFinding(ctx, contract_id, finding_id, dto) },
            { name: 'contracts_ai_extract_obligations', description: 'Extract obligation suggestions from a contract version (they stay PENDING_REVIEW until a human confirms).', permission: 'contracts.contracts.review', module: M, resource_type: 'contract_obligation', input: z.object({ contract_id: z.string().uuid(), version_id: z.string().uuid() }), handler: (ctx, a) => this.ai.extractObligations(ctx, a.contract_id, a.version_id) },
            { name: 'contracts_ai_obligations_review', description: 'Confirm (optionally corrected) or reject an AI-extracted obligation suggestion.', permission: 'contracts.obligations.manage', module: M, resource_type: 'contract_obligation', sensitive: true, input: ReviewExtractionSchema.extend({ contract_id: z.string().uuid(), obligation_id: z.string().uuid() }), handler: (ctx, { contract_id, obligation_id, ...dto }) => this.ai.reviewExtraction(ctx, contract_id, obligation_id, dto) },
            { name: 'contracts_clauses_list', description: 'Search the clause library.', permission: 'contracts.contracts.read', module: M, resource_type: 'contract_clause', input: LibraryQuerySchema, handler: (ctx, a) => this.library.listClauses(ctx, a) },
            { name: 'contracts_templates_list', description: 'List contract templates.', permission: 'contracts.contracts.read', module: M, resource_type: 'contract_template', input: LibraryQuerySchema, handler: (ctx, a) => this.library.listTemplates(ctx, a) },
        ]);
    }
}
