import { Controller, ForbiddenException, Get, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiProduces, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireOrgMember } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { withMediaUrls } from '@/shared/media/media-urls';
import { RealtimeService } from './realtime.service';

/**
 * Server-Sent Events stream of the realtime layer (one per browser tab). Plain HTTP, so it passes every proxy and load
 * balancer without sticky sessions or WebSocket upgrades; Redis pub/sub fans events out across API instances.
 *
 * Auth: the usual `Authorization: Bearer` + `X-Organization-Id` headers (the app reads the stream with fetch, so no token
 * ever goes into a URL). Resume: send `Last-Event-ID` (or `?last_event_id=`, which needs no CORS preflight header) — missed
 * events are replayed when still kept, and the first event
 * `realtime.ready {connection_id, membership_id, replayed}` says whether the client must reload instead.
 *
 * Wire format: `id: <id>` (replayable events only) · `event: <module>.<event>` · `data: <json>`; `: ping` every 20 s.
 */
/** Resume point: the standard header (EventSource, curl) or the query parameter the web app uses. Only stream ids pass. */
function lastEventId(req: Request): string | null {
    const raw = (req.headers['last-event-id'] as string | undefined) ?? (typeof req.query.last_event_id === 'string' ? req.query.last_event_id : undefined);
    return raw && /^\d{1,20}-\d{1,10}$/.test(raw) ? raw : null;
}

@ApiTags('Platform · Realtime')
@ApiBearerAuth()
@Controller('realtime')
@UseGuards(JwtGuard, PermissionsGuard)
export class RealtimeController {
    constructor(private readonly realtime: RealtimeService) { }

    @Get('stream')
    @RequireOrgMember()
    @ApiProduces('text/event-stream')
    @ApiHeader({ name: 'Last-Event-ID', required: false, description: 'Id of the last event you received, to resume a dropped stream. Format `<digits>-<digits>`; other values are ignored.' })
    @ApiQuery({ name: 'last_event_id', required: false, description: 'Same as the `Last-Event-ID` header, for clients that cannot set it. The header wins when both are sent.', schema: { type: 'string' } })
    @ApiOperation({
        summary: 'Open the live event stream',
        description: [
            'Opens a Server-Sent Events stream of live updates for you in the current organization: new messages, presence, calls, notifications and other events published to you, your organization or the conversations and rooms you belong to. Open one stream per browser tab or client; it is plain HTTP, so it works through proxies and load balancers.',
            '',
            '**Live data.** `data.changed` `{tables}` arrives whenever records of your organization change, from any channel (web app, REST API, MCP and AI agents, automation, customer portal). It carries table names only: reload what you show through the REST API.',
            '',
            "**Wire format.** Each event is `event: <module>.<event>` with a JSON `data` line, plus an `id:` line for events that can be replayed. A `: ping` comment is sent every 20 seconds, and `retry: 3000` asks the client to reconnect after 3 seconds.",
            '',
            '**Resuming.** Send the last id you received in `Last-Event-ID` (or `last_event_id`) and missed events are replayed while they are still kept. The first event is always `realtime.ready` with `connection_id`, `membership_id` and `replayed`: when `replayed` is false, events may have been missed and you should reload the data on screen.',
            '',
            '`403` `realtime_member_required` when the caller is not an organization member.',
        ].join('\n'),
    })
    async stream(@CurrentOrg() ctx: OrgContext, @Req() req: Request, @Res() res: Response) {
        if (!ctx.membership_id) throw new ForbiddenException({ message: 'Live updates are for organization members', code: 'realtime_member_required' });
        res.status(200);
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no'); // nginx: do not buffer the stream
        res.flushHeaders();
        req.socket.setKeepAlive(true);
        req.socket.setNoDelay(true);
        req.socket.setTimeout(0);
        res.write('retry: 3000\n\n');

        let closed = false;
        let connectionId: string | null = null;
        const done = () => {
            closed = true;
            if (connectionId) void this.realtime.close(connectionId);
            connectionId = null;
        };
        req.on('close', done);
        res.on('error', done);
        const write = (chunk: string) => {
            if (closed || res.writableEnded) throw new Error('stream closed');
            res.write(chunk);
        };
        const conn = await this.realtime.open(
            ctx,
            {
                send: (e) => write(`${e.id ? `id: ${e.id}\n` : ''}event: ${e.event}\ndata: ${JSON.stringify(withMediaUrls(e.data))}\n\n`),
                ping: () => write(': ping\n\n'),
            },
            lastEventId(req),
        );
        connectionId = conn.id;
        if (closed) done();
    }
}
