import { Module } from '@nestjs/common';
import { AiIntegrationModule } from '@/integrations/ai/ai.module';
import { AutomationMcp } from './automation.mcp';
import { AutomationTrash } from './automation.trash';
import { AutomationSearch } from './automation.search';
import { AutomationEngineService } from './engine/automation-engine.service';
import { AutomationWorkerService } from './engine/automation-worker.service';
import { DateTriggerService } from './engine/date-trigger.service';
import { ApprovalPoliciesController } from './approval-policies/approval-policies.controller';
import { ApprovalPoliciesService } from './approval-policies/approval-policies.service';
import { JobHandlerRegistry } from './jobs/job-handler.registry';
import { JobsController } from './jobs/jobs.controller';
import { JobsService } from './jobs/jobs.service';
import { SchedulerService } from './jobs/scheduler.service';
import { RulesController } from './rules/rules.controller';
import { RulesService } from './rules/rules.service';
import { RunsController } from './runs/runs.controller';
import { RunsService } from './runs/runs.service';
import { AutomationInsightsService } from './settings/automation-insights.service';
import { AutomationSettingsController } from './settings/automation-settings.controller';
import { AutomationSettingsService } from './settings/automation-settings.service';
import { WebhookDeliveryService } from './webhooks/webhook-delivery.service';
import { WebhooksController } from './webhooks/webhooks.controller';
import { WebhooksService } from './webhooks/webhooks.service';
import { BlockRegistryService } from './catalog/block-registry.service';
import { BlockExecutorService } from './engine/block-executor.service';
import { InboundReceiverController } from './webhooks/inbound-receiver.controller';

/**
 * 20 Automation Engine. Other modules:
 *  - publish events with `EventsService.publish` (the engine consumes the bus) and add their keys to `catalog/trigger-catalog.ts`;
 *  - expose actions as MCP tools: every tool is a workflow block (`tool.<name>`); friendlier curated blocks live in `catalog/block-catalog.ts`;
 *  - host recurring work with `JobHandlerRegistry.register(...)` + `SchedulerService.ensureJob(...)` (both exported).
 */
@Module({
    imports: [AiIntegrationModule],
    controllers: [ApprovalPoliciesController, RulesController, RunsController, WebhooksController, InboundReceiverController, JobsController, AutomationSettingsController],
    providers: [
        JobHandlerRegistry,
        ApprovalPoliciesService,
        SchedulerService,
        AutomationSettingsService,
        WebhookDeliveryService,
        BlockRegistryService,
        BlockExecutorService,
        AutomationEngineService,
        AutomationWorkerService,
        DateTriggerService,
        RulesService,
        RunsService,
        WebhooksService,
        JobsService,
        AutomationInsightsService,
        AutomationMcp,
        AutomationTrash, AutomationSearch,
    ],
    exports: [JobHandlerRegistry, SchedulerService, AutomationEngineService, WebhookDeliveryService],
})
export class AutomationModule { }
