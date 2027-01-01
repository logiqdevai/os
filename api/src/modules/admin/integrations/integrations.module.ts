import { Module } from '@nestjs/common';
import { IntegrationsController } from './integrations.controller';
import { IntegrationsService } from './integrations.service';
import { AdminAccessService } from '../shared/admin-access.service';
import { IntegrationsMcp } from './integrations.mcp';

@Module({
    controllers: [IntegrationsController],
    providers: [IntegrationsService, IntegrationsMcp, AdminAccessService],
})
export class IntegrationsModule { }
