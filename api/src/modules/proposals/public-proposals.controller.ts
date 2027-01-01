import { Body, Controller, Get, Headers, Param, Post, Req, StreamableFile } from '@nestjs/common';
import { streamable } from '@/modules/files/utils/streamable.utils';
import { ApiHeader, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from '@/shared/authorization/decorators/require-permission.decorator';
import { ProposalPublicService } from './proposal-public.service';
import { PublicCommentDto, PublicDecisionDto, PublicEngagementDto, PublicSelectionDto, PublicSendCodeDto, PublicVerifyDto } from './dto/proposal.dto';
import { requestMeta } from '@/shared/utils/http/request-meta.utils';
import { PublicRequestMeta } from './interfaces/proposal-public.interface';

const meta = (req: Request, access?: string): PublicRequestMeta => ({ ...requestMeta(req), access: access ?? null });

const TOKEN_PARAM = { name: 'token', description: 'The token from the customer proposal link (`/p/<token>`). It is the credential: no login is needed.' };
const ACCESS_HEADER = { name: 'X-Proposal-Access', required: false, description: 'Access ID returned by the verify endpoint. Required for links that need email verification; valid for 24 hours.' };

/**
 * Customer proposal link (no login). The token in the URL is the credential; only its sha256 is stored.
 * EMAIL_VERIFIED links also need the X-Proposal-Access header returned by /verify.
 */
@ApiTags('Public · Proposals')
@Public()
@Controller('public/proposals')
export class PublicProposalsController {
    constructor(private readonly publicProposals: ProposalPublicService) { }

    @Get(':token')
    @ApiParam(TOKEN_PARAM) @ApiHeader(ACCESS_HEADER)
    @ApiOperation({
        summary: 'Get the proposal for the customer',
        description: [
            'Returns the sent version as the customer sees it: organization name and logo, proposal header, document labels in the proposal language, recipient, customer-visible sections with variables filled, line items, payment schedule, totals for the current optional-item selection, the latest decision and customer-visible comments.',
            '',
            '`state` is `ACTIVE`, `DECIDED` (accepted or rejected), `EXPIRED`, `CANCELLED` (header only) or `VERIFICATION_REQUIRED` (header plus a masked email `hint`; verify first). A proposal past its validity date is marked expired on access.',
            '',
            'While active, each call counts a view; one `VIEWED` event is recorded per IP address every 30 minutes and the first view publishes `proposals.proposal.viewed`. Errors: `404` `proposal_link_invalid`; `429` `rate_limited`.',
        ].join('\n'),
    })
    view(@Param('token') token: string, @Req() req: Request, @Headers('x-proposal-access') access?: string) {
        return this.publicProposals.view(token, meta(req, access));
    }

    @Get(':token/pdf')
    @ApiParam(TOKEN_PARAM) @ApiHeader(ACCESS_HEADER)
    @ApiOperation({
        summary: 'Download the proposal PDF',
        description: 'Streams the sent version as a PDF. Records a `DOWNLOADED` event and publishes `proposals.proposal.downloaded`. Errors: `404` `proposal_link_invalid` (also for cancelled proposals); `403` `proposal_verification_required` when the link needs email verification and no valid `X-Proposal-Access` header is sent; `429` `rate_limited`.',
    })
    async pdf(@Param('token') token: string, @Req() req: Request, @Headers('x-proposal-access') access?: string): Promise<StreamableFile> {
        return streamable(await this.publicProposals.downloadPdf(token, meta(req, access)));
    }

    @Post(':token/engagement')
    @ApiParam(TOKEN_PARAM) @ApiHeader(ACCESS_HEADER)
    @ApiOperation({
        summary: 'Report reading time',
        description: 'Beacon for the proposal page: adds the seconds spent on the page and per section since the last beacon (at most 120 seconds each per call) to the current view, grouped by `session_id`. Used for engagement tracking only. Never fails on bad state: returns `{ recorded: false }` when rate limited, the proposal is cancelled or verification is missing, otherwise `{ recorded: true }`. `404` `proposal_link_invalid` for an unknown link.',
    })
    engagement(@Param('token') token: string, @Body() dto: PublicEngagementDto, @Req() req: Request, @Headers('x-proposal-access') access?: string) {
        return this.publicProposals.engagement(token, dto, meta(req, access));
    }

    @Post(':token/selection')
    @ApiParam(TOKEN_PARAM) @ApiHeader(ACCESS_HEADER)
    @ApiOperation({
        summary: 'Price a selection of optional items',
        description: 'Returns the `totals` for the given optional line items and the accepted `selected_optional_item_ids`. Nothing is stored on the proposal until the customer accepts; an `OPTIONAL_ITEM_TOGGLED` event is recorded for tracking. Errors: `400` `not_optional_item`; `403` `proposal_verification_required`; `409` `proposal_not_active` when the proposal is decided, expired or cancelled; `404` `proposal_link_invalid`; `429` `rate_limited`.',
    })
    select(@Param('token') token: string, @Body() dto: PublicSelectionDto, @Req() req: Request, @Headers('x-proposal-access') access?: string) {
        return this.publicProposals.select(token, dto.selected_optional_item_ids, meta(req, access));
    }

    @Post(':token/decision')
    @ApiParam(TOKEN_PARAM) @ApiHeader(ACCESS_HEADER)
    @ApiOperation({
        summary: 'Accept, decline or request changes',
        description: [
            'Records the customer decision on the sent version with the signer name, email and title, IP address and user agent.',
            '',
            '- `ACCEPTED` needs `terms_accepted: true` and is signed with the typed name, or with a drawn signature (`signature_type: DRAWN` + `signature_data_url`, a PNG data URL kept with the acceptance). The chosen optional items are stored, totals are recalculated and the proposal becomes `ACCEPTED`, ready to convert into a contract.',
            '- `REJECTED` and `CHANGES_REQUESTED` need `feedback`, which is also saved as a customer comment. Changes requested keeps the link active.',
            '',
            'Returns `{ state, decision, recorded_at }`. Publishes `proposals.proposal.accepted`, `rejected` or `changes_requested`. Errors: `400` `terms_not_accepted`, `feedback_required`, `signature_image_required` or `not_optional_item`; `403` `proposal_verification_required`; `409` `proposal_not_active`; `429` `rate_limited`.',
        ].join('\n'),
    })
    decide(@Param('token') token: string, @Body() dto: PublicDecisionDto, @Req() req: Request, @Headers('x-proposal-access') access?: string) {
        return this.publicProposals.decide(token, dto, meta(req, access));
    }

    @Post(':token/comments')
    @ApiParam(TOKEN_PARAM) @ApiHeader(ACCESS_HEADER)
    @ApiOperation({
        summary: 'Post a customer comment',
        description: 'Adds a customer-visible comment or question, optionally on a section of the sent version. When `author_name` matches the proposal contact, the comment is linked to that contact. Returns the comment. Publishes `proposals.proposal.customer_commented`. Errors: `404` `reference_not_found` for a section that is not part of the sent version; `403` `proposal_verification_required`; `409` `proposal_not_active`; `429` `rate_limited`.',
    })
    comment(@Param('token') token: string, @Body() dto: PublicCommentDto, @Req() req: Request, @Headers('x-proposal-access') access?: string) {
        return this.publicProposals.comment(token, dto, meta(req, access));
    }

    @Post(':token/send-code')
    @ApiParam(TOKEN_PARAM)
    @ApiOperation({
        summary: 'Email a one-time access code',
        description: 'For links that need email verification. Emails a 6-digit code, valid for 10 minutes, when `email` is the proposal contact or a recipient the proposal was sent to. The answer is the same either way (`{ sent: true, expires_in_seconds }`), so it cannot be used to discover addresses; outside production, when mail is not configured, `dev_code` is included. Errors: `400` `verification_not_required`; `429` `rate_limited`; `404` `proposal_link_invalid`.',
    })
    sendCode(@Param('token') token: string, @Body() dto: PublicSendCodeDto, @Req() req: Request) {
        return this.publicProposals.sendCode(token, dto.email, meta(req));
    }

    @Post(':token/verify')
    @ApiParam(TOKEN_PARAM)
    @ApiOperation({
        summary: 'Verify the one-time access code',
        description: 'Checks the latest code sent for this link. On success returns `{ access, expires_in_seconds }`: send `access` as the `X-Proposal-Access` header on the other endpoints; it is valid for 24 hours. Errors: `400` `code_expired` (request a new code); `400` `code_invalid` with `attempts_left`; `429` `code_locked` after too many wrong attempts or `rate_limited`; `404` `proposal_link_invalid`.',
    })
    verify(@Param('token') token: string, @Body() dto: PublicVerifyDto, @Req() req: Request) {
        return this.publicProposals.verify(token, dto.code, meta(req));
    }
}
