import { Module } from '@nestjs/common';
import { McpModule } from '@/core/mcp/mcp.module';
import { AiIntegrationModule } from '@/integrations/ai/ai.module';
import { HelpModule } from '@/modules/help/help.module';
import { AssistantController } from './assistant.controller';
import { AssistantService } from './assistant.service';
import { AssistantToolsService } from './assistant-tools.service';
import { AssistantPageContextService } from './assistant-page-context';

/** In-app AI assistant (21): chats, the agent loop on the organization's AI connection, and its four tools. */
@Module({
    imports: [McpModule, AiIntegrationModule, HelpModule],
    controllers: [AssistantController],
    providers: [AssistantService, AssistantToolsService, AssistantPageContextService],
})
export class AssistantModule { }
