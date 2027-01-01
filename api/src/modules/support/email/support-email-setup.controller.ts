import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { SupportEmailService } from './support-email.service';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { SetInboundSecretDto } from './dto/support-email.dto';

@ApiTags('Support · Email')
@ApiBearerAuth()
@Controller('support/channels')
@UseGuards(JwtGuard, PermissionsGuard)
export class SupportEmailSetupController {
    constructor(private readonly email: SupportEmailService) { }

    @Get(':id/email-setup')
    @RequireAnyPermission('support.inboxes.read', 'support.inboxes.manage')
    @ApiParam({ name: 'id', description: 'ID of the email support channel (UUID).' })
    @ApiOperation({
        summary: 'Get email channel setup',
        description: [
            'Returns what you need to connect an email channel: its address, the `inbound_url` to point your inbound email webhook or forwarder at, whether an inbound signing secret is set (the secret itself is never returned) and when, when the last email arrived, and whether the channel is verified.',
            '',
            '`outbound` tells whether the organization has an email sending connection for replies, with its name and provider, or the reason it is missing. Answers `400` `channel_not_email` for channels of another type.',
        ].join('\n'),
    })
    setup(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.email.setup(ctx, id);
    }

    @Post(':id/email-secret')
    @RequirePermission('support.inboxes.manage')
    @ApiParam({ name: 'id', description: 'ID of the email support channel (UUID).' })
    @ApiOperation({
        summary: 'Set the inbound email secret',
        description: [
            'Sets the secret that inbound email requests for this channel must be signed with, replacing any previous one. It is stored encrypted.',
            '',
            '- Paste the `whsec_…` signing secret of a Resend inbound webhook in `secret`; the response then has `secret: null`.',
            '- Or omit `secret` to generate one. The response returns it once in `secret`, together with `sendgrid_inbound_url`, the URL to use in SendGrid Inbound Parse (SendGrid cannot sign, so the secret is part of that URL).',
            '',
            'The response always includes `inbound_url`. Records an audit event. Answers `400` `channel_not_email` for channels of another type.',
        ].join('\n'),
    })
    setSecret(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SetInboundSecretDto) {
        return this.email.setInboundSecret(ctx, id, dto.secret);
    }
}
