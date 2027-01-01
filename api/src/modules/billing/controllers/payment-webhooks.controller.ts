import { ApiExcludeEndpoint, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Controller, Headers, HttpCode, Param, ParseUUIDPipe, Post, RawBodyRequest, Req, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PaymentProvidersService } from '../services/payment-providers.service';
import { Public } from '@/shared/authorization/decorators/require-permission.decorator';
import { Request } from 'express';

/** Provider webhooks: public, verified with the connection's own signing secret, idempotent (ProviderWebhookEvent). */
@ApiTags('Billing · Webhooks')
@Controller('webhooks/payments')
@UseGuards(JwtGuard)
export class PaymentWebhooksController {
    constructor(private readonly providers: PaymentProvidersService) { }

    @ApiOperation({
        summary: 'Receive a payment provider webhook',
        description: 'Endpoint the payment provider calls with events for one connection. The request is verified with the signing secret of that connection (`stripe-signature` header) and stored once per provider event ID, so retries are processed only once. Handles successful and failed payments, refunds, disputes and payouts. Answers `400` `webhook_rejected` for an unknown connection or missing signature and `400` `webhook_failed` when processing fails (the provider retries).',
    })
    @ApiParam({ name: 'connectionId', description: 'ID of the payment provider connection the events belong to (UUID).' })
    @Post(':connectionId')
    @Public()
    @HttpCode(200)
    @ApiExcludeEndpoint()
    receive(@Param('connectionId', ParseUUIDPipe) connectionId: string, @Req() req: RawBodyRequest<Request>, @Headers('stripe-signature') signature?: string) {
        return this.providers.handleWebhook(connectionId, req.rawBody, signature);
    }
}
