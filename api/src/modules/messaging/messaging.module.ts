import { Module } from '@nestjs/common';
import { FilesModule } from '@/modules/files/files.module';
import { NotificationsModule } from '@/modules/notifications/notifications.module';
import { MessageRemindersService } from './services/message-reminders.service';
import { ChannelsController } from './controllers/channels.controller';
import { MessagesController } from './controllers/messages.controller';
import { MessagingWorkspaceController } from './controllers/workspace.controller';
import { MessagingAdminController } from './controllers/messaging-admin.controller';
import { ChannelsService } from './services/channels.service';
import { MessagesService } from './services/messages.service';
import { MessagingAccessService } from './services/messaging-access.service';
import { MessagingRealtimeService } from './services/messaging-realtime.service';
import { PresenceService } from './services/presence.service';
import { MessagingAttachmentsService } from './services/attachments.service';
import { ChannelCallsService } from './services/calls.service';
import { MessagingModerationService } from './services/moderation.service';
import { MessagingGovernanceService } from './services/governance.service';
import { MessagingAdminService } from './services/messaging-admin.service';
import { MessagingRealtimeLifecycle } from './messaging.realtime';
import { CallMediaService } from './services/call-media.service';
import { DocsModule } from '../docs/docs.module';
import { ProjectsModule } from '../projects/projects.module';
import { TasksModule } from '../tasks/tasks.module';
import { CrmModule } from '../crm/crm.module';
import { SupportModule } from '../support/support.module';
import { BillingModule } from '../billing/billing.module';
import { ProposalsModule } from '../proposals/proposals.module';
import { ContractsModule } from '../contracts/contracts.module';
import { MessageRecordSharesService } from './services/record-shares.service';
import { MessagingMcp } from './messaging.mcp';
import { MessageWorkService } from './services/message-work.service';
import { MessagingSearch } from './messaging.search';
import { MessagingEncryptionService } from './services/encryption.service';
import { MessagingEncryptionController } from './controllers/encryption.controller';

/**
 * 12 Messaging & Team Communication: channels, DMs, messages, threads, reactions, pins, read state, presence + realtime (shared SSE layer, core/realtime);
 * files (17 Documents), huddles / calls, moderation, retention + legal hold + exports, admin (overview, guests, settings, integrations),
 * end-to-end encryption (12 §56: member keys, conversation key epochs and envelopes).
 */
import { MessageTimersService } from './services/message-timers.service';
import { MessagingHooksController } from './controllers/messaging-hooks.controller';

@Module({
    // Record shares (12 §24) check readability with each owning module's scoped read.
    imports: [FilesModule, NotificationsModule, DocsModule, ProjectsModule, TasksModule, CrmModule, SupportModule, BillingModule, ProposalsModule, ContractsModule],
    controllers: [ChannelsController, MessagesController, MessagingWorkspaceController, MessagingAdminController, MessagingHooksController, MessagingEncryptionController],
    providers: [
        MessagingAccessService, MessagingRealtimeService, MessagesService, ChannelsService, PresenceService, MessagingRealtimeLifecycle, CallMediaService, MessagingMcp,
        MessagingAttachmentsService, ChannelCallsService, MessagingModerationService, MessagingGovernanceService, MessagingAdminService, MessageRemindersService,
        MessagingEncryptionService, MessageTimersService, MessageRecordSharesService, MessageWorkService, MessagingSearch,
    ],
    exports: [MessagingAccessService, MessagesService, ChannelsService, MessagingRealtimeService, MessagingEncryptionService],
})
export class MessagingModule { }
