import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req, StreamableFile, UseGuards } from '@nestjs/common';
import { streamable } from '@/modules/files/utils/streamable.utils';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, Public, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { SignaturesService } from './signatures.service';
import { CancelSignatureRequestDto, ResendSignatureRequestDto, CreateSignatureRequestDto, DeclineDto, SendCodeDto, SignDto, SignatureRequestQuery, SignatureRequestQuerySchema, VerifyCodeDto } from './dto/signature.dto';

const READ = 'contracts.signatures.read';

const REQUEST_PARAM = { name: 'id', description: 'ID of the signature request (UUID).' };
const TOKEN_PARAM = { name: 'token', description: "The signer's single-use signing token from the signing link (`/sign/<token>`)." };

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
            "**Delivery.** The first signers are emailed through the organization's mail connection. The response contains `links` with every signer's signing URL (shown only here), `email_sent` and `mail_configured`, so you can hand out links yourself when mail is not set up. Requests expire after `expires_in_days` (default 30); automatic reminders follow `reminder_settings` (default every 3 days, at most 3).",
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

const meta = (req: Request) => ({ ip: req.ip ?? null, user_agent: (req.headers['user-agent'] as string | undefined) ?? null });

/**
 * Public signing flow (no login). Possession of the single-use token identifies the signer; identity is then proven
 * with a one-time email code. The token is never stored, only its SHA-256.
 */
@ApiTags('Public · Signing')
@Controller('public/sign')
@UseGuards(JwtGuard)
export class PublicSigningController {
    constructor(private readonly signatures: SignaturesService) { }

    @Get(':token') @Public()
    @ApiParam(TOKEN_PARAM)
    @ApiOperation({
        summary: 'Get the signing state',
        description: [
            'Returns what the signing page needs: `state`, the organization (name, logo), contract number and title, version label and content hash, parties, message, expiry, the signer (masked email and phone, `identity_verified`, `sms_available`), all signers with their status and the current consent text.',
            '',
            '`state` is `ACTIVE` (your turn), `WAITING` (an earlier signer must sign first), `SIGNED`, `COMPLETED`, `DECLINED`, `CANCELLED` or `EXPIRED`. `sections` (the document text) is returned only after identity verification within the last 12 hours; the first such view records a `VIEWED` event. An expired request is closed on access.',
            '',
            'No authentication: the token is the credential. `404` `signing_link_invalid` for an unknown or replaced token.',
        ].join('\n'),
    })
    state(@Param('token') token: string, @Req() req: Request) { return this.signatures.publicState(token, meta(req)); }

    @Post(':token/send-code') @Public()
    @ApiParam(TOKEN_PARAM)
    @ApiOperation({
        summary: 'Send a one-time identity code',
        description: [
            'Sends a 6-digit code that proves the signer controls their email or phone. It goes by SMS when the signer has a phone number and the organization has an SMS connection (unless `channel` is `EMAIL`), otherwise by email; a failed SMS falls back to email. The code expires after 10 minutes.',
            '',
            'Returns `channel`, `fallback` (`sms_failed`, `sms_not_configured`, `no_phone` or `null`), the masked `recipient` and `expires_in_seconds`.',
            '',
            "Errors: `409` `signing_<state>` when it is not the signer's turn; `429` `verification_rate_limited` after 5 codes in 15 minutes or `verification_locked` after too many wrong codes; `503` `verification_email_failed` when no channel could deliver the code.",
        ].join('\n'),
    })
    sendCode(@Param('token') token: string, @Body() dto: SendCodeDto, @Req() req: Request) { return this.signatures.sendCode(token, meta(req), dto.channel); }

    @Post(':token/verify') @Public()
    @ApiParam(TOKEN_PARAM)
    @ApiOperation({
        summary: 'Verify the one-time identity code',
        description: 'Checks the latest code. On success the signer is marked identity-verified (by email or SMS) for 12 hours and the response is `{ verified: true }`. Errors: `410` `verification_expired` (request a new code); `400` `verification_invalid` with the attempts left; `429` `verification_locked` for 15 minutes after too many wrong attempts. Records an audit event either way.',
    })
    verify(@Param('token') token: string, @Body() dto: VerifyCodeDto, @Req() req: Request) { return this.signatures.verify(token, dto, meta(req)); }

    @Post(':token/sign') @Public()
    @ApiParam(TOKEN_PARAM)
    @ApiOperation({
        summary: 'Sign the contract',
        description: [
            'Signs with a typed name (`TYPED` + `typed_name`) or a drawn image (`DRAWN` + a PNG data URL), after accepting the consent text whose `consent_text_id` the signing state returned. The API checks that the document still matches the hash it was locked with and records IP address, user agent, consent version and document hash as evidence.',
            '',
            'When the last signer signs, the request becomes `FULLY_SIGNED`, the version `SIGNED`, and the contract `ACTIVE` (or `FULLY_SIGNED` when its effective date is in the future); the signed PDF and the certificate are stored, and every signer gets a confirmation email. Otherwise the next sequential signers are invited. Returns the new signing state.',
            '',
            'Errors: `409` `identity_not_verified`, `document_changed` or `signing_<state>`; `400` `consent_text_invalid`, `typed_name_required` or `signature_image_required`.',
        ].join('\n'),
    })
    sign(@Param('token') token: string, @Body() dto: SignDto, @Req() req: Request) { return this.signatures.sign(token, dto, meta(req)); }

    @Post(':token/decline') @Public()
    @ApiParam(TOKEN_PARAM)
    @ApiOperation({
        summary: 'Decline to sign',
        description: 'Declines with a `reason`. The whole request becomes `DECLINED`, the version goes back to `APPROVED` and the contract to `READY_FOR_SIGNATURE`, so the sender can revise and send again. Allowed while the request is open, also before it is your turn. Returns the new signing state; `409` `signing_<state>` when the request is already closed. Publishes `contracts.signature.declined`.',
    })
    decline(@Param('token') token: string, @Body() dto: DeclineDto, @Req() req: Request) { return this.signatures.decline(token, dto, meta(req)); }

    @Get(':token/document.pdf') @Public()
    @ApiParam(TOKEN_PARAM)
    @ApiOperation({
        summary: 'Download the signed document',
        description: "Streams the signer's copy of the signed contract (document plus signature page) as a PDF. Available only after everyone signed: `409` `signed_document_not_ready` before that. `404` `signing_link_invalid` for an unknown or replaced token. No authentication: the token is the credential.",
    })
    async signedPdf(@Param('token') token: string): Promise<StreamableFile> { return streamable(await this.signatures.publicSignedPdf(token)); }

    @Get(':token/certificate.pdf') @Public()
    @ApiParam(TOKEN_PARAM)
    @ApiOperation({
        summary: 'Download the completion certificate PDF',
        description: "Streams the completion certificate as a PDF for this signer. Other signers' email addresses are masked. Available only after everyone signed: `409` `certificate_not_ready` before that. `404` `signing_link_invalid` for an unknown or replaced token. No authentication: the token is the credential.",
    })
    async certificatePdf(@Param('token') token: string): Promise<StreamableFile> { return streamable(await this.signatures.publicCertificatePdf(token)); }

    @Get(':token/certificate') @Public()
    @ApiParam(TOKEN_PARAM)
    @ApiOperation({
        summary: 'Get the completion certificate',
        description: "Returns the completion certificate as JSON (document hashes, signers, identity and consent evidence, event trail), with other signers' email addresses masked. Available only after everyone signed: `409` `certificate_not_ready` before that. `404` `signing_link_invalid` for an unknown or replaced token.",
    })
    certificate(@Param('token') token: string) { return this.signatures.publicCertificate(token); }
}
