import { ApiExcludeEndpoint, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Body, Controller, HttpCode, Post, RawBodyRequest, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { CalendarConnectionsService } from './calendar-connections.service';
import { ComposioClient } from '@/integrations/composio/composio.client';
import { Public } from '@/shared/authorization/decorators/require-permission.decorator';
import { Request } from 'express';

/** Composio webhooks (trigger events, expired accounts): public, verified with COMPOSIO_WEBHOOK_SECRET. */
@ApiTags('Calendar · Sync')
@Controller('webhooks/composio')
@UseGuards(JwtGuard)
export class ComposioWebhooksController {
    constructor(
        private readonly connections: CalendarConnectionsService,
        private readonly composio: ComposioClient,
    ) { }

    @ApiOperation({ summary: 'Receive calendar provider webhooks', description: 'Internal endpoint for the integration service: provider changes start a pull and expired authorizations mark the connection as `ERROR`. Public, verified by signature (`401` `invalid_signature`). Excluded from the public reference.' })
    @Post()
    @Public()
    @HttpCode(200)
    @ApiExcludeEndpoint()
    receive(@Req() req: RawBodyRequest<Request>, @Body() body: Record<string, unknown>) {
        if (!this.composio.verifyWebhook(req.headers, req.rawBody ?? JSON.stringify(body))) throw new UnauthorizedException({ message: 'Invalid signature', code: 'invalid_signature' });
        return this.connections.onWebhook(body);
    }
}
