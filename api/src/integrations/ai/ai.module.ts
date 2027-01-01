import { Module } from '@nestjs/common';
import { OrgAiService } from './services/org-ai.service';
import { ModelPricingService } from './pricing/model-pricing.service';
import { IntegrationSpendAlertsService } from '../integration-spend-alerts.service';
import { SemanticIndexService } from './retrieval/semantic-index.service';
import { SemanticIndexJobs } from './retrieval/semantic-index.jobs';

@Module({
    imports: [],
    providers: [OrgAiService, ModelPricingService, IntegrationSpendAlertsService, SemanticIndexService, SemanticIndexJobs],
    exports: [OrgAiService, ModelPricingService, SemanticIndexService],
})
export class AiIntegrationModule { }
