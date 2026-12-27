import { Module } from '@nestjs/common';
import { AiService } from './services/ai.service';
import { OrgAiService } from './services/org-ai.service';
import { AiConfig } from './utils/ai.config';
import { IntegrationSpendAlertsService } from '../integration-spend-alerts.service';

@Module({
    imports: [],
    providers: [AiService, AiConfig, OrgAiService, IntegrationSpendAlertsService],
    exports: [AiService, OrgAiService],
})
export class AiIntegrationModule { }
