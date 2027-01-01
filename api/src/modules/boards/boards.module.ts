import { Module } from '@nestjs/common';
import { NotificationsModule } from '@/modules/notifications/notifications.module';
import { FilesModule } from '@/modules/files/files.module';
import { AiIntegrationModule } from '@/integrations/ai/ai.module';
import { HeadlessBoardEngine } from './engine/headless-board-engine';
import { BoardsAccessService } from './services/boards-access.service';
import { BoardDocumentService } from './services/board-document.service';
import { BoardSettingsService } from './services/board-settings.service';
import { BoardsService } from './services/boards.service';
import { BoardSharesService } from './services/board-shares.service';
import { BoardContentService } from './services/board-content.service';
import { BoardCommentsService } from './services/board-comments.service';
import { BoardVersionsService } from './services/board-versions.service';
import { BoardSpacesService } from './services/board-spaces.service';
import { BoardTransferService } from './services/board-transfer.service';
import { BoardLinksService } from './services/board-links.service';
import { BoardsController } from './boards.controller';
import { BoardsMcp } from './boards.mcp';
import { BoardsLifecycle } from './boards.lifecycle';
import { BoardsTrash } from './boards.trash';
import { BoardsSearch } from './boards.search';
import { BoardAiService } from './services/board-ai.service';
import { BoardAiController } from './board-ai.controller';
import { BoardAiMcp } from './board-ai.mcp';
import { BoardScriptRunner } from './engine/script-runner';
import { BoardFigmaService } from './services/board-figma.service';
import { BoardScriptsService } from './services/board-scripts.service';
import { BoardPluginsService } from './services/board-plugins.service';
import { BoardExtensionsController } from './board-extensions.controller';
import { BoardExtensionsMcp } from './board-extensions.mcp';

/** 21 Boards — whiteboards, diagrams and design files on the OpenPencil engine (live collaboration over SSE). */
import { BoardCollabController } from './board-collab.controller';
import { BoardCollabMcp } from './board-collab.mcp';
import { BoardCollabService } from './services/board-collab.service';
import { BoardLibraryEngine } from './engine/board-library-engine';
import { BoardSpacesController } from './board-spaces.controller';

@Module({
    imports: [NotificationsModule, FilesModule, AiIntegrationModule],
    controllers: [BoardSpacesController, BoardAiController, BoardExtensionsController, BoardCollabController, BoardsController],
    providers: [
        HeadlessBoardEngine, BoardsAccessService, BoardDocumentService, BoardSettingsService, BoardsService, BoardSharesService, BoardContentService,
        BoardCommentsService, BoardVersionsService, BoardSpacesService, BoardTransferService, BoardLinksService, BoardsMcp, BoardsLifecycle, BoardsTrash, BoardsSearch,
        BoardAiService, BoardAiMcp,
        BoardScriptRunner, BoardFigmaService, BoardScriptsService, BoardPluginsService, BoardExtensionsMcp,
        BoardLibraryEngine, BoardCollabService, BoardCollabMcp,
    ],
    exports: [BoardsAccessService, BoardsService, BoardLinksService, BoardContentService],
})
export class BoardsModule { }
