import { Body, Controller, Delete, Get, HttpException, Param, ParseUUIDPipe, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { AssistantService } from './assistant.service';
import { AssistantStreamEvent } from './assistant.types';
import {
    ApprovalDecisionDto,
    ApprovalDecisionSchema,
    AssistantConversationQuery,
    AssistantConversationQuerySchema,
    SendAssistantMessageDto,
    SendAssistantMessageSchema,
} from './assistant.dto';

const PERM = 'platform.assistant.use';

/**
 * In-app AI assistant (21). Chats are private to their member. Sending a message and approving an action answer with a
 * text/event-stream (`event: <name>` + `data: <json>`, see AssistantStreamEvent); closing the request stops the answer.
 */
@ApiTags('Assistant')
@ApiBearerAuth()
@Controller('assistant')
@UseGuards(JwtGuard, PermissionsGuard)
export class AssistantController {
    constructor(private readonly assistant: AssistantService) { }

    @Get('status')
    @RequirePermission(PERM)
    @ApiOperation({ summary: 'Whether an AI connection is set up (provider, model, spend limit)' })
    status(@CurrentOrg() ctx: OrgContext) {
        return this.assistant.status(ctx);
    }

    @Get('conversations')
    @RequirePermission(PERM)
    @ApiOperation({ summary: 'My chats with the assistant, newest first' })
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(AssistantConversationQuerySchema)) query: AssistantConversationQuery) {
        return this.assistant.list(ctx, query);
    }

    @Get('conversations/:id')
    @RequirePermission(PERM)
    @ApiOperation({ summary: 'One of my chats with its messages' })
    get(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.assistant.get(ctx, id);
    }

    @Delete('conversations/:id')
    @RequirePermission(PERM)
    @ApiOperation({ summary: 'Delete one of my chats' })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.assistant.remove(ctx, id);
    }

    @Post('messages')
    @RequirePermission(PERM)
    @ApiOperation({ summary: 'Send a message (new chat without conversation_id); streams the answer (text/event-stream)' })
    send(@CurrentOrg() ctx: OrgContext, @Body(new ZodValidationPipe(SendAssistantMessageSchema)) dto: SendAssistantMessageDto, @Req() req: Request, @Res() res: Response) {
        return this.stream(req, res, (emit, signal) => this.assistant.send(ctx, dto, emit, signal));
    }

    @Post('conversations/:id/approvals')
    @RequirePermission(PERM)
    @ApiOperation({ summary: 'Approve or cancel an action the assistant proposed; streams the rest of the answer' })
    decide(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(ApprovalDecisionSchema)) dto: ApprovalDecisionDto, @Req() req: Request, @Res() res: Response) {
        return this.stream(req, res, (emit, signal) => this.assistant.decide(ctx, id, dto, emit, signal));
    }

    /** Run a turn and write its events as SSE. Errors before the first byte still answer with a normal JSON error. */
    private async stream(req: Request, res: Response, run: (emit: (e: AssistantStreamEvent) => void, signal: AbortSignal) => Promise<void>) {
        const abort = new AbortController();
        let started = false;
        const start = () => {
            if (started) return;
            started = true;
            res.status(200);
            res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-transform');
            res.setHeader('Connection', 'keep-alive');
            res.setHeader('X-Accel-Buffering', 'no');
            res.flushHeaders();
            req.socket.setNoDelay(true);
            req.socket.setTimeout(0);
        };
        res.on('close', () => {
            if (!res.writableFinished) abort.abort();
        });
        const emit = (e: AssistantStreamEvent) => {
            start();
            if (res.writableEnded || res.destroyed) return;
            res.write(`event: ${e.event}\ndata: ${JSON.stringify(e.data)}\n\n`);
        };
        const ping = setInterval(() => started && !res.writableEnded && res.write(': ping\n\n'), 15_000);
        try {
            await run(emit, abort.signal);
        } catch (error) {
            if (!started) {
                clearInterval(ping);
                throw error; // Nest's exception filter answers with the usual JSON error
            }
            const body = error instanceof HttpException ? (error.getResponse() as { message?: string; code?: string }) : null;
            emit({ event: 'error', data: { message: body?.message ?? 'Something went wrong.', code: body?.code ?? 'assistant_error' } });
            emit({ event: 'done', data: { status: 'failed' } });
        } finally {
            clearInterval(ping);
        }
        if (!res.writableEnded) res.end();
    }
}
