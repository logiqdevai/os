import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { BoardAccessRequestStatus } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { RealtimeService } from '@/core/realtime/realtime.service';
import { BoardDocumentService } from './services/board-document.service';

const ROOM_PREFIX = 'boards.room:';
const TRASH_DAYS = 30;

/**
 * Board rooms and housekeeping: a tab that disconnects leaves its room (presence + last-out checkpoint); daily jobs
 * expire automatic checkpoints (retention), stale access requests, and purge boards 30 days in the trash (21 §4, §13).
 */
@Injectable()
export class BoardsLifecycle implements OnModuleInit {
    private readonly logger = new Logger(BoardsLifecycle.name);

    constructor(private readonly prisma: PrismaService, private readonly realtime: RealtimeService, private readonly docs: BoardDocumentService) { }

    onModuleInit() {
        this.realtime.onRoomLeave(async ({ room, entry }) => {
            if (!room.startsWith(ROOM_PREFIX)) return;
            await this.docs.afterLeave(room.slice(ROOM_PREFIX.length), entry).catch((e: Error) => this.logger.warn(`room leave failed: ${e.message}`));
        });
    }

    @Cron(CronExpression.EVERY_DAY_AT_4AM, { name: 'boards-housekeeping' })
    async housekeeping() {
        const now = new Date();
        const versions = await this.prisma.boardVersion.deleteMany({ where: { expires_at: { lt: now } } });
        const requests = await this.prisma.boardAccessRequest.updateMany({ where: { status: BoardAccessRequestStatus.PENDING, expires_at: { lt: now } }, data: { status: BoardAccessRequestStatus.EXPIRED } });
        const purged = await this.prisma.board.deleteMany({ where: { deleted_at: { lt: new Date(now.getTime() - TRASH_DAYS * 86_400_000) } } });
        if (versions.count || requests.count || purged.count) this.logger.log(`boards housekeeping: ${versions.count} checkpoints expired, ${requests.count} requests expired, ${purged.count} boards purged`);
    }
}
