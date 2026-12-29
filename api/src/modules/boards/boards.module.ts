import { Module } from '@nestjs/common';
import { NotificationsModule } from '@/modules/notifications/notifications.module';
import { FilesModule } from '@/modules/files/files.module';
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
import { BoardsController, BoardSpacesController } from './boards.controller';
import { BoardsMcp } from './boards.mcp';
import { BoardsLifecycle } from './boards.lifecycle';

/** 21 Boards — whiteboards, diagrams and design files on the OpenPencil engine (live collaboration over SSE). */
@Module({
    imports: [NotificationsModule, FilesModule],
    controllers: [BoardSpacesController, BoardsController],
    providers: [
        HeadlessBoardEngine, BoardsAccessService, BoardDocumentService, BoardSettingsService, BoardsService, BoardSharesService, BoardContentService,
        BoardCommentsService, BoardVersionsService, BoardSpacesService, BoardTransferService, BoardLinksService, BoardsMcp, BoardsLifecycle,
    ],
    exports: [BoardsAccessService, BoardsService, BoardLinksService, BoardContentService],
})
export class BoardsModule { }
