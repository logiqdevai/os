import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, Param, ParseEnumPipe, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { ComplianceService } from '../compliance.service';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { ConsentQuery, ConsentQuerySchema, CreateSuppressionDto, RemoveSuppressionDto, SetConsentDto, SuppressionQuery, SuppressionQuerySchema } from '../dto/audience.dto';
import { CommChannel } from 'generated/prisma';

export const CONTACT_ID = { name: 'contactId', description: 'ID of the CRM contact (UUID).' };

@ApiTags('Communications · Consent & suppression')
@ApiBearerAuth()
@Controller('communications')
@UseGuards(JwtGuard, PermissionsGuard)
export class ComplianceController {
    constructor(private readonly compliance: ComplianceService) { }

    @Get('consents')
    @RequirePermission('communications.consents.read')
    @ApiOperation({
        summary: 'List consent records',
        description: [
            'Returns a page of consent records, one per contact and channel, most recently updated first. Each record includes the `status`, `source`, `consented_at`, `withdrawn_at`, notes, evidence and the contact (name, email, mobile and company).',
            '',
            "Filter by `channel`, `status` or `source`. `search` matches the contact's first name, last name or email. Sort with `order_by` set to `updated_at`, `consented_at` or `created_at`. Contacts that never gave or refused consent have no record.",
        ].join('\n'),
    })
    consents(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ConsentQuerySchema)) query: ConsentQuery) {
        return this.compliance.consents(ctx, query);
    }

    @Get('consents/:contactId')
    @ApiParam(CONTACT_ID)
    @RequirePermission('communications.consents.read')
    @ApiOperation({
        summary: 'Get the consent of a contact',
        description: 'Returns the `contact`, its `consents` (one record per channel that has one) and `history`: the 50 most recent consent changes from the audit trail, newest first, with who made each change, through which channel (app, API or MCP) and the before and after values. Answers `404` `contact_not_found` when the contact does not exist in your organization.',
    })
    contactConsents(@CurrentOrg() ctx: OrgContext, @Param('contactId', ParseUUIDPipe) contactId: string) {
        return this.compliance.contactConsents(ctx, contactId);
    }

    @Put('consents/:contactId/:channel')
    @ApiParam(CONTACT_ID)
    @ApiParam({ name: 'channel', enum: CommChannel, description: 'Channel the consent applies to: `EMAIL` or `SMS`.' })
    @RequirePermission('communications.consents.manage')
    @ApiOperation({
        summary: 'Set the consent of a contact',
        description: [
            "Records a contact's marketing consent on one channel, creating or replacing the record. Store proof in `evidence` (for example the form, IP address and consent text version) for compliance audits.",
            '',
            "- `OPTED_IN` sets `consented_at` and lifts an active unsubscribe or consent-withdrawn suppression of the contact's address on that channel. With double opt-in on in the communication settings (the default), a contact who is not already opted in becomes `PENDING_DOUBLE_OPT_IN` instead and gets an email or SMS with a confirmation link (valid 7 days); the consent becomes `OPTED_IN` when they confirm. `PENDING_DOUBLE_OPT_IN` always sends the confirmation. Answers `400` `consent_no_address` when the contact has no address on that channel.",
            "- `OPTED_OUT` sets `withdrawn_at` and adds the contact's address to the suppression list with reason `CONSENT_WITHDRAWN`, so marketing stops immediately.",
            '',
            "`source` defaults to `MANUAL`. Omitted `notes` and `evidence` keep their previous values. The SMS address is the contact's mobile, or phone when no mobile is set.",
            '',
            "Records a sensitive audit event (shown in the contact's consent history) and emits `communications.consent.updated`. Answers `404` `contact_not_found` for an unknown contact.",
        ].join('\n'),
    })
    setConsent(
        @CurrentOrg() ctx: OrgContext,
        @Param('contactId', ParseUUIDPipe) contactId: string,
        @Param('channel', new ParseEnumPipe(CommChannel)) channel: CommChannel,
        @Body() dto: SetConsentDto,
    ) {
        return this.compliance.setConsent(ctx, contactId, channel, dto);
    }

    @Get('suppressions')
    @RequirePermission('communications.suppressions.manage')
    @ApiOperation({
        summary: 'List suppressed addresses',
        description: [
            'Returns a page of suppression entries, newest first. A suppressed address receives no campaign or one-off customer messages; entries with `blocks_transactional: true` (hard bounces, or entries added that way) also block transactional and notification messages.',
            '',
            'Each entry has the `channel`, normalized `address`, `reason`, `expires_at` (soft bounces expire after 7 days), notes, and the linked contact and source campaign when known. Filter by `channel` or `reason`; `search` matches part of the address. Removed entries are hidden unless you pass `removed=true`, which returns only removed ones. Sort with `order_by` set to `created_at`, `address` or `expires_at`.',
        ].join('\n'),
    })
    suppressions(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(SuppressionQuerySchema)) query: SuppressionQuery) {
        return this.compliance.suppressions(ctx, query);
    }

    @Post('suppressions')
    @RequirePermission('communications.suppressions.manage')
    @ApiOperation({
        summary: 'Suppress an address',
        description: [
            'Adds an email address or phone number to the suppression list so it stops receiving campaign and one-off customer messages. Set `blocks_transactional: true` to block transactional and notification messages too, and `expires_at` for a temporary block.',
            '',
            'The address is normalized (lower-case email, E.164 phone) and linked to the matching CRM contact when one exists. Suppressing an address that is already listed, or was removed earlier, updates and reactivates the existing entry, so the call is safe to repeat. `reason` defaults to `MANUAL`.',
            '',
            'Answers `400` `invalid_address` for an invalid email or a phone number not in E.164 format. Records a sensitive audit event and emits `communications.suppression.added`.',
        ].join('\n'),
    })
    addSuppression(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateSuppressionDto) {
        return this.compliance.addSuppression(ctx, dto);
    }

    @Post('suppressions/:id/remove')
    @ApiParam({ name: 'id', description: 'ID of the suppression entry (UUID).' })
    @RequirePermission('communications.suppressions.manage')
    @ApiOperation({
        summary: 'Remove an address from the suppression list',
        description: 'Lifts a suppression so the address can receive messages again. The entry is kept with `removed_at` set, for the record; an optional `reason` is appended to its notes. Consent is not changed: contacts without opt-in are still skipped by campaigns that require consent. Answers `404` `suppression_not_found` for an unknown entry. Records a sensitive audit event and emits `communications.suppression.removed`.',
    })
    removeSuppression(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RemoveSuppressionDto) {
        return this.compliance.removeSuppression(ctx, id, dto.reason);
    }
}
