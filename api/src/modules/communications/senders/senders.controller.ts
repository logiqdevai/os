import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CommChannel } from 'generated/prisma';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { SendersService } from './senders.service';
import { CreateSenderDomainDto, CreateSenderIdentityDto, UpdateSenderDomainDto, UpdateSenderIdentityDto } from './dto/sender.dto';

const MANAGE = 'communications.sender_identities.manage';
/** Pickers in the campaign wizard / composer only need to read senders. */
const READ_ANY = [MANAGE, 'communications.campaigns.read', 'communications.messages.create', 'communications.templates.read'];

const DOMAIN_ID = { name: 'id', description: 'ID of the sending domain (UUID).' };
const IDENTITY_ID = { name: 'id', description: 'ID of the sender identity (UUID).' };

@ApiTags('Communications · Senders')
@ApiBearerAuth()
@Controller('communications')
@UseGuards(JwtGuard, PermissionsGuard)
export class SendersController {
    constructor(private readonly senders: SendersService) { }

    @Get('sender-domains')
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'List sending domains',
        description: 'Returns every sending domain of the organization, oldest first, with its verification `status`, the DNS records to publish (`dns_records`, each with its own status), the SPF, DKIM and overall verification times, the last check time, a `failure_reason` explaining what is missing, and the number of sender identities on the domain.',
    })
    listDomains(@CurrentOrg() ctx: OrgContext) {
        return this.senders.listDomains(ctx);
    }

    @Post('sender-domains')
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Add a sending domain',
        description: [
            "Adds a domain you want to send email from and registers it at the organization's connected email provider, which returns the DKIM and SPF records to publish in DNS. A recommended DMARC record is added to the list, and with a `tracking_domain` a `TRACKING` CNAME record that points it at the API host. Publish the records, then call the verify endpoint.",
            '',
            'When no email provider is connected, or the provider rejects the domain, the domain is still saved with placeholder records and a `failure_reason`; connect the provider, remove the domain and add it again to get the real records. The domain is lower-cased. Answers `409` `sender_domain_exists` when it was already added. Records an audit event and emits `communications.sender_domain.created`.',
        ].join('\n'),
    })
    createDomain(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateSenderDomainDto) {
        return this.senders.createDomain(ctx, dto);
    }

    @Post('sender-domains/:id/verify')
    @ApiParam(DOMAIN_ID)
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Verify a sending domain',
        description: [
            'Asks the email provider to check the DNS records of the domain and saves the result: `status` becomes `VERIFIED`, `PENDING` (DNS changes can take up to 72 hours) or `FAILED`, with per-record statuses and a `failure_reason`. Call it again after publishing or fixing records; it is safe to repeat.',
            '',
            'When the domain becomes verified, email sender identities on that domain that were waiting for verification become `VERIFIED` and usable. A `tracking_domain` is checked with a DNS lookup at the same time: when its CNAME points at the API host, `tracking_domain_verified_at` is set and tracked links and the open pixel of emails sent from this domain use it (otherwise the API domain). Records an audit event. Returns the updated domain.',
        ].join('\n'),
    })
    verifyDomain(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.senders.verifyDomain(ctx, id);
    }

    @Patch('sender-domains/:id')
    @ApiParam(DOMAIN_ID)
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Change the tracking domain of a sending domain',
        description: [
            'Sets, changes or removes (`null`) the custom tracking domain used for tracked links and the open pixel of emails sent from this domain. A new tracking domain starts unverified, with a `TRACKING` CNAME record in `dns_records` that points at the API host: publish it, then call the verify endpoint. Until it is verified, and after it is removed, tracked links use the API domain.',
            '',
            'Records an audit event and emits `communications.sender_domain.updated`. Returns the updated domain.',
        ].join('\n'),
    })
    updateDomain(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSenderDomainDto) {
        return this.senders.updateDomain(ctx, id, dto);
    }

    @Delete('sender-domains/:id')
    @ApiParam(DOMAIN_ID)
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Remove a sending domain',
        description: 'Deletes the sending domain permanently (it does not go to the trash) and returns `{ success: true }`. The domain is not removed at the email provider. Records an audit event and emits `communications.sender_domain.deleted`.',
    })
    removeDomain(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.senders.removeDomain(ctx, id);
    }

    @Get('sender-identities')
    @ApiQuery({ name: 'channel', required: false, enum: CommChannel, description: 'Only identities of this channel. Unknown values are ignored and every identity is returned.' })
    @RequireAnyPermission(...READ_ANY)
    @ApiOperation({
        summary: 'List sender identities',
        description: 'Returns the from addresses (email) and sender ids (SMS) the organization can send as, grouped by channel with the default first, then by address. Each identity has its `status` (`VERIFIED` identities can send), `display_name`, `reply_to_address`, `is_default`, `failure_reason`, and its domain and branch when set.',
    })
    listIdentities(@CurrentOrg() ctx: OrgContext, @Query('channel') channel?: CommChannel) {
        return this.senders.listIdentities(ctx, Object.values(CommChannel).includes(channel as CommChannel) ? channel : undefined);
    }

    @Post('sender-identities')
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Add a sender identity',
        description: [
            'Adds an address the organization sends from.',
            '',
            '- **Email:** the address is verified when its domain is a verified sending domain; otherwise it stays `PENDING_VERIFICATION` until the domain is verified.',
            '- **SMS:** an E.164 number or an alphanumeric sender id of 3 to 11 characters (with at least one letter). It is `VERIFIED` when an SMS provider is connected.',
            '',
            'The first identity of a channel becomes its default; `is_default: true` makes the new one the default and clears the previous default. Errors: `400` `invalid_address`, `404` `branch_not_found`, `409` `sender_identity_exists`. Records an audit event and emits `communications.sender_identity.created`.',
        ].join('\n'),
    })
    createIdentity(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateSenderIdentityDto) {
        return this.senders.createIdentity(ctx, dto);
    }

    @Patch('sender-identities/:id')
    @ApiParam(IDENTITY_ID)
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Update a sender identity',
        description: 'Changes the display name, reply-to address, branch, default flag or address of a sender identity. Send only the fields to change. A new address is validated and verified again like a new identity. Setting `is_default: true` clears the default flag of the other identities of the channel. The channel cannot change: sending another `channel` answers `400` `sender_identity_channel_locked` (add a new sender instead). Answers `404` `branch_not_found` for an unknown branch, and `409` `sender_identity_exists` when the address is taken. Records an audit event and emits `communications.sender_identity.updated`.',
    })
    updateIdentity(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSenderIdentityDto) {
        return this.senders.updateIdentity(ctx, id, dto);
    }

    @Post('sender-identities/:id/verify')
    @ApiParam(IDENTITY_ID)
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Re-check a sender identity',
        description: 'Checks the identity again and updates its `status`: an email address is verified when its domain is a verified sending domain; an SMS sender is verified when an SMS provider is connected. Use it after verifying a domain or connecting a provider. Records an audit event. Returns the updated identity.',
    })
    verifyIdentity(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.senders.verifyIdentity(ctx, id);
    }

    @Delete('sender-identities/:id')
    @ApiParam(IDENTITY_ID)
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Remove a sender identity',
        description: 'Deletes the sender identity permanently (it does not go to the trash) and returns `{ success: true }`. Records an audit event and emits `communications.sender_identity.deleted`.',
    })
    removeIdentity(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.senders.removeIdentity(ctx, id);
    }
}
