import { Controller, ForbiddenException, Get, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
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

@ApiTags('Realtime')
@ApiBearerAuth()
@Controller('realtime')
@UseGuards(JwtGuard, PermissionsGuard)
export class RealtimeController {
    constructor(private readonly realtime: RealtimeService) { }

    @Get('stream')
    @RequireOrgMember()
    @ApiOperation({ summary: 'Live event stream (text/event-stream) for the signed-in member: messages, presence, calls, notifications…' })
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
