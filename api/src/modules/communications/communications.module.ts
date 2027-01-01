import { Module } from '@nestjs/common';
import { OrgMailModule } from './delivery/org-mail.module';
import { CommStatsService } from './delivery/comm-stats.service';
import { CommDispatchService } from './delivery/comm-dispatch.service';
import { CommQueueService } from './delivery/comm-queue.service';
import { CommMessageProcessor } from './delivery/comm-message.processor';
import { CampaignProcessor } from './campaigns/campaign.processor';
import { AudienceService } from './audience/audience.service';
import { ListsService } from './audience/lists.service';
import { SegmentsService } from './audience/segments.service';
import { ComplianceService } from './audience/compliance.service';
import { ComplianceController } from './audience/controllers/compliance.controller';
import { SendersService } from './senders/senders.service';
import { SendersController } from './senders/senders.controller';
import { TemplatesService } from './templates/templates.service';
import { TemplatesController } from './templates/templates.controller';
import { CampaignsService } from './campaigns/campaigns.service';
import { CampaignRunnerService } from './campaigns/campaign-runner.service';
import { CampaignVariantsService } from './campaigns/campaign-variants.service';
import { CampaignsController } from './campaigns/campaigns.controller';
import { MessagesService } from './messages/messages.service';
import { MessagesController } from './messages/messages.controller';
import { AnalyticsService } from './analytics/analytics.service';
import { CommSettingsService } from './analytics/comm-settings.service';
import { AnalyticsController } from './analytics/analytics.controller';
import { TrackingController } from './tracking/tracking.controller';
import { TopicsService } from './topics/topics.service';
import { TopicsController } from './topics/topics.controller';
import { CommAiService } from './ai/comm-ai.service';
import { CommAiController } from './ai/comm-ai.controller';
import { AiIntegrationModule } from '@/integrations/ai/ai.module';
import { CommThreadsService } from './threads/comm-threads.service';
import { CommThreadsController } from './threads/comm-threads.controller';
import { CommunicationsMcp } from './communications.mcp';
import { CommunicationsTrash } from './communications.trash';
import { CommunicationsSearch } from './communications.search';
import { ListsController } from './audience/controllers/lists.controller';
import { SegmentsController } from './audience/controllers/segments.controller';

/**
 * 11 Communication Center — outbound email & SMS (docs/features/11-communication-center.md).
 * Provider keys come from the organization's own IntegrationConnection (Resend / Twilio), never from .env.
 * Other modules send through CommDispatchService / MessagesService (exported) so consent, suppression and history stay in one place.
 * Background sending runs on BullMQ: comm-messages (one job per send / retry) and comm-campaigns (start, A/B release,
 * finalize, and the reconciliation sweep). See CommQueueService.
 */
@Module({
    imports: [AiIntegrationModule, OrgMailModule],
    controllers: [
        AnalyticsController, CampaignsController, TemplatesController, ListsController, SegmentsController, ComplianceController,
        MessagesController, SendersController, TrackingController, TopicsController, CommAiController, CommThreadsController,
    ],
    providers: [
        CommStatsService, CommDispatchService, CommQueueService, CommMessageProcessor, CampaignProcessor, AudienceService, ListsService, SegmentsService, ComplianceService,
        SendersService, TemplatesService, CampaignsService, CampaignRunnerService, CampaignVariantsService, MessagesService, AnalyticsService, CommSettingsService, TopicsService, CommAiService, CommThreadsService, CommunicationsMcp, CommunicationsTrash, CommunicationsSearch,
    ],
    exports: [MessagesService, CommDispatchService, TemplatesService, OrgMailModule],
})
export class CommunicationsModule { }
