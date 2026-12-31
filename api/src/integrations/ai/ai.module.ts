import { Module } from '@nestjs/common';
import { OrgAiService } from './services/org-ai.service';
import { ModelPricingService } from './pricing/model-pricing.service';
import { IntegrationSpendAlertsService } from '../integration-spend-alerts.service';

@Module({
    imports: [],
    providers: [OrgAiService, ModelPricingService, IntegrationSpendAlertsService],
    exports: [OrgAiService, ModelPricingService],
})
export class AiIntegrationModule { }
