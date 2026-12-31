import { Controller, Get, HttpStatus, Query, Res } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import {
    HealthQuerySchema,
    type HealthQueryType,
} from './dto/health-query.schema';
import { HealthService } from './health.service';
import { HealthCheckStatus } from './interfaces/health.interface';

@ApiTags('Platform · Health')
@Controller('health')
export class HealthController {
    constructor(private readonly healthService: HealthService) {}

    @Get()
    @ApiOperation({
        summary: 'Check API health',
        description: [
            'Reports whether the API is up. Public, no authentication needed, so it suits load balancers and uptime monitors.',
            '',
            'Without parameters it answers `200` with `service: "api"`, `status: "ok"`, a `timestamp` and `uptime_ms` since the process started. Pass `postgres=true` or `redis=true` (one at a time) to check that dependency instead: the response gives its `status` (`ok`, `down` or `not_configured`), the check time in `ms` and an optional `message`.',
            '',
            '**Errors.** `503` when the requested dependency is `down`; `400` when both `postgres` and `redis` are set.',
        ].join('\n'),
    })
    @ApiQuery({
        name: 'postgres',
        required: false,
        type: Boolean,
        description: 'Set to `true` or `1` to check the Postgres database instead of the API process. Cannot be combined with `redis`.',
    })
    @ApiQuery({
        name: 'redis',
        required: false,
        type: Boolean,
        description: 'Set to `true` or `1` to check Redis instead of the API process. Cannot be combined with `postgres`.',
    })
    @ApiResponse({ status: 200, description: 'The API, or the requested dependency, is up (or not configured).' })
    @ApiResponse({ status: 503, description: 'The requested dependency is down.' })
    async getHealth(
        @Query(new ZodValidationPipe(HealthQuerySchema)) query: HealthQueryType,
        @Res() response: Response,
    ) {
        const result = await this.healthService.check(query);
        const statusCode =
            result.service !== 'api' &&
            result.status === HealthCheckStatus.DOWN
                ? HttpStatus.SERVICE_UNAVAILABLE
                : HttpStatus.OK;

        return response.status(statusCode).json(result);
    }
}
