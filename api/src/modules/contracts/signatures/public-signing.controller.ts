import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, Param, Post, Req, StreamableFile, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { SignaturesService } from './signatures.service';
import { Public } from '@/shared/authorization/decorators/require-permission.decorator';
import { Request } from 'express';
import { requestMeta } from '@/shared/utils/http/request-meta.utils';
import { DeclineDto, SendCodeDto, SignDto, VerifyCodeDto } from './dto/signature.dto';
import { streamable } from '@/modules/files/utils/streamable.utils';

export const TOKEN_PARAM = { name: 'token', description: "The signer's single-use signing token from the signing link (`/sign/<token>`)." };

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
            'Returns what the signing page needs: `state`, the organization (name, logo, public details for the footer), contract number and title, `language` (the contract\'s) and `labels` (the page wording in that language; emails and the consent text use it too), version label and content hash, parties, message, expiry, the signer (masked email and phone, `identity_verified`, `sms_available`), all signers with their status and the current consent text in the contract\'s language.',
            '',
            '`state` is `ACTIVE` (your turn), `WAITING` (an earlier signer must sign first), `SIGNED`, `COMPLETED`, `DECLINED`, `CANCELLED` or `EXPIRED`. `sections` (the document text, `{{…}}` placeholders filled from the contract) is returned only after identity verification within the last 12 hours; the first such view records a `VIEWED` event. An expired request is closed on access.',
            '',
            'No authentication: the token is the credential. `404` `signing_link_invalid` for an unknown or replaced token.',
        ].join('\n'),
    })
    state(@Param('token') token: string, @Req() req: Request) { return this.signatures.publicState(token, requestMeta(req)); }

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
    sendCode(@Param('token') token: string, @Body() dto: SendCodeDto, @Req() req: Request) { return this.signatures.sendCode(token, requestMeta(req), dto.channel); }

    @Post(':token/verify') @Public()
    @ApiParam(TOKEN_PARAM)
    @ApiOperation({
        summary: 'Verify the one-time identity code',
        description: 'Checks the latest code. On success the signer is marked identity-verified (by email or SMS) for 12 hours and the response is `{ verified: true }`. Errors: `410` `verification_expired` (request a new code); `400` `verification_invalid` with the attempts left; `429` `verification_locked` for 15 minutes after too many wrong attempts. Records an audit event either way.',
    })
    verify(@Param('token') token: string, @Body() dto: VerifyCodeDto, @Req() req: Request) { return this.signatures.verify(token, dto, requestMeta(req)); }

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
    sign(@Param('token') token: string, @Body() dto: SignDto, @Req() req: Request) { return this.signatures.sign(token, dto, requestMeta(req)); }

    @Post(':token/decline') @Public()
    @ApiParam(TOKEN_PARAM)
    @ApiOperation({
        summary: 'Decline to sign',
        description: 'Declines with a `reason`. The whole request becomes `DECLINED` (the other signers who already got the document are emailed in the contract\'s language), the version goes back to `APPROVED` and the contract to `READY_FOR_SIGNATURE`, so the sender can revise and send again. Allowed while the request is open, also before it is your turn. Returns the new signing state; `409` `signing_<state>` when the request is already closed. Publishes `contracts.signature.declined`.',
    })
    decline(@Param('token') token: string, @Body() dto: DeclineDto, @Req() req: Request) { return this.signatures.decline(token, dto, requestMeta(req)); }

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
