import { Module } from '@nestjs/common';
import { OrgAiService } from './services/org-ai.service';
import { IntegrationSpendAlertsService } from '../integration-spend-alerts.service';

@Module({
    imports: [],
    providers: [OrgAiService, IntegrationSpendAlertsService],
    exports: [OrgAiService],
})
export class AiIntegrationModule { }
