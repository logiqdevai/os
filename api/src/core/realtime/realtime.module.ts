import { Global, Module } from '@nestjs/common';
import { RealtimeBus } from './realtime-bus';
import { RealtimeController } from './realtime.controller';
import { RealtimeService } from './realtime.service';
import { DataChangesService } from './data-changes.service';

/**
 * Realtime layer shared by every module: SSE stream (`GET /realtime/stream`), Redis pub/sub fan-out across API
 * instances, Last-Event-ID resume, connection registry and presence hooks. Inject `RealtimeService` anywhere (global).
 * `DataChangesService` pushes `data.changed` to each organization when its data changes (live pages, no refresh).
 */
@Global()
@Module({
    controllers: [RealtimeController],
    providers: [RealtimeBus, RealtimeService, DataChangesService],
    exports: [RealtimeService],
})
export class RealtimeModule { }
