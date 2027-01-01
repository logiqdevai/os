import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, StreamableFile, UseGuards } from '@nestjs/common';
import { streamable } from '@/modules/files/utils/streamable.utils';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { SignaturesService } from './signatures.service';
import { CancelSignatureRequestDto, ResendSignatureRequestDto, CreateSignatureRequestDto, SignatureRequestQuery, SignatureRequestQuerySchema } from './dto/signature.dto';

const READ = 'contracts.signatures.read';

const REQUEST_PARAM = { name: 'id', description: 'ID of the signature request (UUID).' };
@ApiTags('Contracts · Signatures')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtGuard, PermissionsGuard)
export class SignaturesController {
    constructor(private readonly signatures: SignaturesService) { }

    @Post('contracts/:id/versions/:vid/signature-requests') @RequirePermission('contracts.signatures.send')
    @ApiParam({ name: 'id', description: 'ID of the contract (UUID).' }) @ApiParam({ name: 'vid', description: 'ID of the contract version to sign (UUID). It must be the current version.' })
    @ApiOperation({
        summary: 'Send a contract version for signature',
        description: [
            'Creates a signature request bound to this exact version, locks the version (`LOCKED_FOR_SIGNATURE`, with its content hash) and sets the contract status to `READY_FOR_SIGNATURE`.',
            '',
            '**Signers.** Pass `signers`, or leave it out to use the required signatories of the contract parties (one signing position per party). `SEQUENTIAL` (default) invites signers in `order`; signers with the same order sign in parallel. `PARALLEL` invites everyone at once. Each signer gets a single-use link and proves their identity with a one-time code before signing.',
            '',
            "**Delivery.** The first signers are emailed through the organization's mail connection. The invitation, reminders and the completed/declined emails use the contract's `language`. The response contains `links` with every signer's signing URL (shown only here, with `emailed` per signer and `active` = it is their turn), `email_sent` and `mail_configured`, so you can hand out links yourself when mail is not set up. Requests expire after `expires_in_days` (default 30); automatic reminders follow `reminder_settings` (default every 3 days, at most 3).",
            '',
            'Errors (`409`): `version_not_current`, `version_not_approved` (submit it for approval first), `blocking_comments`, `approval_incomplete`, `signature_request_active`. `400`: `unresolved_variables` (with `missing`), `signers_required`, `signatory_not_found`, `duplicate_signer_email`. Records an audit event and publishes `contracts.signature.requested`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('vid', ParseUUIDPipe) vid: string, @Body() dto: CreateSignatureRequestDto) { return this.signatures.create(ctx, id, vid, dto); }

    @Get('signature-requests') @RequirePermission(READ)
    @ApiOperation({
        summary: 'List signature requests',
        description: 'Returns a paginated list of signature requests on contracts you can see, newest first. Filter by `status` (comma-separated) and `contract_id`; `search` matches the contract title or number and signer names or emails. Each item includes the contract, the version label and the signers with their status, `viewed_at` and `signed_at`.',
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(SignatureRequestQuerySchema)) q: SignatureRequestQuery) { return this.signatures.findAll(ctx, q); }

    @Get('signature-requests/:id') @RequirePermission(READ)
    @ApiParam(REQUEST_PARAM)
    @ApiOperation({
        summary: 'Get a signature request',
        description: 'Returns the request with its contract, version (label, content hash, status), signers (status, identity verification, consent, signature type, timestamps, decline reason, IP address) and the full evidence trail of signature events in order. `404` `signature_request_not_found` when it does not exist or its contract is outside your scope.',
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) { return this.signatures.findOne(ctx, id); }

    @Get('signature-requests/:id/certificate') @RequirePermission(READ)
    @ApiParam(REQUEST_PARAM)
    @ApiOperation({
        summary: 'Get the completion certificate of a request',
        description: 'Returns the evidence record of a signature request as JSON: document number, title, version, content hash and signed hash; signing order and timestamps; per signer the identity method and time, consent text version, signature type, view and sign times, IP address and user agent; and every signature event. Available at any status, so you can also inspect requests still in progress.',
    })
    certificate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) { return this.signatures.certificate(ctx, id); }

    @Get('signature-requests/:id/certificate/pdf') @RequirePermission(READ)
    @ApiParam(REQUEST_PARAM)
    @ApiOperation({
        summary: 'Download the completion certificate PDF',
        description: 'Streams the completion certificate as a PDF file. Once the request is fully signed the certificate is stored in Files and later downloads return that stored file. The certificate lists the document hashes, the identity verification of each signer, consent, signature and timestamps, and the event trail. `404` `signature_request_not_found`.',
    })
    async certificatePdf(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string): Promise<StreamableFile> { return streamable(await this.signatures.certificatePdf(ctx, id)); }

    @Get('contracts/:id/versions/:vid/pdf') @RequirePermission('contracts.contracts.read')
    @ApiParam({ name: 'id', description: 'ID of the contract (UUID).' }) @ApiParam({ name: 'vid', description: 'ID of the contract version (UUID).' })
    @ApiOperation({
        summary: 'Download a contract version as PDF',
        description: "Streams the version as a branded PDF: parties block, then every section (appendix sections start on a new page). Wording follows the contract's language. For a fully signed version you get the stored signed document, which adds a signature page with each signer's typed name or drawn signature.",
    })
    async versionPdf(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('vid', ParseUUIDPipe) vid: string): Promise<StreamableFile> { return streamable(await this.signatures.versionPdf(ctx, id, vid)); }

    @Post('signature-requests/:id/remind') @RequirePermission('contracts.signatures.send')
    @ApiParam(REQUEST_PARAM)
    @ApiOperation({
        summary: 'Remind signers whose turn it is',
        description: [
            'Emails a reminder to every unfinished signer whose turn it is. Each reminded signer gets a new single-use link, so their previous link stops working. Later signers in a sequential order are not contacted.',
            '',
            'Returns the new `links` (shown only here), `email_sent` and `mail_configured`. `409` `signature_request_closed` when the request is no longer in progress. Records an audit event and a reminder signature event per signer.',
        ].join('\n'),
    })
    remind(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) { return this.signatures.remind(ctx, id); }

    @Post('signature-requests/:id/resend') @RequirePermission('contracts.signatures.send')
    @ApiParam(REQUEST_PARAM)
    @ApiOperation({
        summary: 'Resend a contract to signers',
        description: [
            'Emails the contract again, with an optional `message`, to the unfinished signers whose turn it is, or only to the ones in `signer_ids`. Each gets a new single-use link; their previous link stops working.',
            '',
            'Returns the new `links` (shown only here), `email_sent` and `mail_configured`. Errors (`409`): `signature_request_closed`; `signer_not_eligible` when a listed signer has finished or it is not their turn yet. Records an audit event.',
        ].join('\n'),
    })
    resend(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ResendSignatureRequestDto) { return this.signatures.resend(ctx, id, dto); }

    @Post('signature-requests/:id/signers/:signerId/link') @RequirePermission('contracts.signatures.send')
    @ApiParam(REQUEST_PARAM) @ApiParam({ name: 'signerId', description: 'ID of the signer (UUID).' })
    @ApiOperation({
        summary: 'Issue a new signing link for a signer',
        description: [
            "Creates a new single-use signing link for one signer and invalidates the old one, for example when a signer lost the email. The link is emailed when the organization's mail is configured and is also returned as `url` (shown only here), with `emailed` and `mail_configured`.",
            '',
            'Errors: `404` `signer_not_found`; `409` `signature_request_closed` or `signer_finished`. Records an audit event.',
        ].join('\n'),
    })
    link(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('signerId', ParseUUIDPipe) signerId: string) { return this.signatures.resendLink(ctx, id, signerId); }

    @Post('signature-requests/:id/cancel') @RequirePermission('contracts.signatures.cancel')
    @ApiParam(REQUEST_PARAM)
    @ApiOperation({
        summary: 'Cancel a signature request',
        description: 'Cancels a request that is still in progress: all signing links stop working, the version goes back from `LOCKED_FOR_SIGNATURE` to `APPROVED`, and the contract returns to `READY_FOR_SIGNATURE` so you can send again or create a new version. Signatures already given stay in the evidence trail. `409` `signature_request_closed` otherwise. Records an audit event and publishes `contracts.signature.cancelled`.',
    })
    cancel(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelSignatureRequestDto) { return this.signatures.cancel(ctx, id, dto); }
}

