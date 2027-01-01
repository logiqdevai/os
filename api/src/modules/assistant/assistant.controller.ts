import { Body, Controller, Delete, Get, HttpException, Param, ParseUUIDPipe, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { AssistantService } from './assistant.service';
import { AssistantStreamEvent } from './interfaces/assistant.interface';
import {
    ApprovalDecisionDto,
    ApprovalDecisionSchema,
    AssistantConversationQuery,
    AssistantConversationQuerySchema,
    SendAssistantMessageDto,
    SendAssistantMessageSchema,
} from './dto/assistant.dto';

const PERM = 'platform.assistant.use';

/**
 * In-app AI assistant (21). Chats are private to their member. Sending a message and approving an action answer with a
 * text/event-stream (`event: <name>` + `data: <json>`, see AssistantStreamEvent); closing the request stops the answer.
 */
@ApiTags('Platform · Assistant')
@ApiBearerAuth()
@Controller('assistant')
@UseGuards(JwtGuard, PermissionsGuard)
export class AssistantController {
    constructor(private readonly assistant: AssistantService) { }

    @Get('status')
    @RequirePermission(PERM)
    @ApiOperation({
        summary: 'Get assistant status',
        description: [
            "Tells you whether the organization has an AI connection the assistant can use. Returns `configured`, the `provider` and `model` in use, `spend_limit_reached` (the connection's monthly spend limit is used up), and a `message` explaining what to do when nothing is configured.",
            '',
            'Also returns `can_manage_integrations` (you hold `organizations.integrations.manage` and can set up the AI connection) and `can_manage_tool_policy` (you hold `organizations.mcp_tools.manage`).',
        ].join('\n'),
    })
    status(@CurrentOrg() ctx: OrgContext) {
        return this.assistant.status(ctx);
    }

    @Get('conversations')
    @RequirePermission(PERM)
    @ApiOperation({
        summary: 'List your assistant chats',
        description: [
            'Lists your own chats with the assistant, most recent activity first. Chats are private: you never see other members\' chats, whatever your permissions.',
            '',
            'Use `q` to filter by title (case-insensitive) and `limit` to cap the result (30 by default, at most 100). Each item has `id`, `title`, `provider`, `model`, `last_message_at` and `created_at`; the list is returned in `items` without pagination.',
            '',
            '`403` `assistant_member_required` when the caller is not an organization member (for example an API key without a member).',
        ].join('\n'),
    })
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(AssistantConversationQuerySchema)) query: AssistantConversationQuery) {
        return this.assistant.list(ctx, query);
    }

    @Get('conversations/:id')
    @RequirePermission(PERM)
    @ApiParam({ name: 'id', description: 'ID of the assistant chat (UUID).' })
    @ApiOperation({
        summary: 'Get an assistant chat',
        description: [
            'Returns one of your chats with all its messages, oldest first. Assistant messages are made of `parts`: `text` parts and `tool_call` parts showing each tool the assistant ran, its `status` (`pending`, `awaiting_approval`, `running`, `done`, `failed` or `rejected`) and its result.',
            '',
            "`404` `assistant_conversation_not_found` when the chat does not exist or belongs to another member.",
        ].join('\n'),
    })
    get(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.assistant.get(ctx, id);
    }

    @Delete('conversations/:id')
    @RequirePermission(PERM)
    @ApiParam({ name: 'id', description: 'ID of the assistant chat (UUID).' })
    @ApiOperation({
        summary: 'Delete an assistant chat',
        description: [
            'Deletes one of your chats and all its messages permanently. Records an audit event. Returns `{ ok: true }`.',
            '',
            "`409` `assistant_busy` while the assistant is still answering in this chat; `404` `assistant_conversation_not_found` when it is not yours.",
        ].join('\n'),
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.assistant.remove(ctx, id);
    }

    @Post('messages')
    @RequirePermission(PERM)
    @ApiProduces('text/event-stream')
    @ApiOperation({
        summary: 'Send a message to the assistant',
        description: [
            'Sends a message and streams the answer. Omit `conversation_id` (or send `null`) to start a new chat, titled from your text; otherwise the message is added to that chat. Pass `page` with the path and title of the screen the user is on so the assistant can resolve references like "this lead".',
            '',
            "The assistant answers with the organization's AI connection and acts through MCP tools with your own permissions. Read tools run directly; write tools run directly only when you set them to Always allow, otherwise the turn ends with `done` `awaiting_approval` and a `tool_call` part waiting for Approve or cancel an assistant action. Tools set to Blocked are never run. Sending a new message cancels any action still waiting for approval in that chat.",
            '',
            '**Streaming.** On success the response is `text/event-stream`. Each event is `event: <name>` plus `data: <json>`: `conversation` (`id`, `title`), `message.created`, `text.delta` (`message_id`, `text`), `text.reset` (discard the text streamed so far for that message), `message.updated`, `error` (`message`, `code`) and finally `done` with `status` `complete`, `awaiting_approval` or `failed`. A comment line `: ping` is sent every 15 seconds. Closing the connection stops the answer.',
            '',
            'Errors raised before the stream starts come back as a normal JSON error; errors after that arrive as an `error` event followed by `done` with `status: "failed"` (for example `ai_spend_limit_reached` or `ai_provider_error`).',
            '',
            "**Errors before the stream.** `400` `ai_not_configured` without an AI connection; `409` `assistant_busy` while the chat is still answering; `404` `assistant_conversation_not_found`.",
        ].join('\n'),
    })
    send(@CurrentOrg() ctx: OrgContext, @Body(new ZodValidationPipe(SendAssistantMessageSchema)) dto: SendAssistantMessageDto, @Req() req: Request, @Res() res: Response) {
        return this.stream(req, res, (emit, signal) => this.assistant.send(ctx, dto, emit, signal));
    }

    @Post('conversations/:id/approvals')
    @RequirePermission(PERM)
    @ApiParam({ name: 'id', description: 'ID of the assistant chat that holds the proposed action (UUID).' })
    @ApiProduces('text/event-stream')
    @ApiOperation({
        summary: 'Approve or cancel an assistant action',
        description: [
            'Decides on a write action the assistant proposed (a `tool_call` part with `status: "awaiting_approval"`), identified by `message_id` and `call_id`. With `decision: "approve"` the tool runs with your permissions; with `"reject"` it is cancelled and the assistant is told not to retry. Either way an audit event is recorded and, once no other action is waiting, the assistant continues its answer.',
            '',
            "With `approve`, `always_allow: true` also sets the tool to Always allow in your MCP tool permissions, for all your AI agents. This is refused for sensitive tools and for tools the organization restricts.",
            '',
            '**Streaming.** On success the response is `text/event-stream`. Each event is `event: <name>` plus `data: <json>`: `conversation` (`id`, `title`), `message.created`, `text.delta` (`message_id`, `text`), `text.reset` (discard the text streamed so far for that message), `message.updated`, `error` (`message`, `code`) and finally `done` with `status` `complete`, `awaiting_approval` or `failed`. A comment line `: ping` is sent every 15 seconds. Closing the connection stops the answer.',
            '',
            'Errors raised before the stream starts come back as a normal JSON error; errors after that arrive as an `error` event followed by `done` with `status: "failed"` (for example `ai_spend_limit_reached` or `ai_provider_error`).',
            '',
            "**Errors before the stream.** `404` `assistant_approval_not_found` when the action is no longer waiting; `404` `assistant_conversation_not_found`; `409` `assistant_busy`; `400` `ai_not_configured`.",
        ].join('\n'),
    })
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
