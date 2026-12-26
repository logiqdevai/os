import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ApiCallLogMiddleware } from './api-call-log.middleware';

/** REST half of the Agent & API activity log (ApiCall, channel API). MCP tool calls are logged by McpService. */
@Module({ providers: [ApiCallLogMiddleware] })
export class ApiCallsModule implements NestModule {
    configure(consumer: MiddlewareConsumer) {
        consumer.apply(ApiCallLogMiddleware).forRoutes('{*splat}');
    }
}
