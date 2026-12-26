import { Global, Module } from '@nestjs/common';
import { RealtimeBus } from './realtime-bus';
import { RealtimeController } from './realtime.controller';
import { RealtimeService } from './realtime.service';

/**
 * Realtime layer shared by every module: SSE stream (`GET /realtime/stream`), Redis pub/sub fan-out across API
 * instances, Last-Event-ID resume, connection registry and presence hooks. Inject `RealtimeService` anywhere (global).
 */
@Global()
@Module({
    controllers: [RealtimeController],
    providers: [RealtimeBus, RealtimeService],
    exports: [RealtimeService],
})
export class RealtimeModule { }
