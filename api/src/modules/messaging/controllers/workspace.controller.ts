import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { ZBody } from '@/modules/finance-shared/zod-body.pipe';
import { CallMediaService, MediaJoinInput, MediaJoinSchema, MediaLeaveInput, MediaLeaveSchema, MediaSignalInput, MediaSignalSchema, MediaStateInput, MediaStateSchema } from '../services/call-media.service';
import type { IncomingFile } from '@/modules/files/services/documents.service';
import { MAX_UPLOAD_BYTES } from '@/modules/files/utils/file-policy.utils';
import { MessagingAttachmentsService } from '../services/attachments.service';
import { CallQuery, CallQuerySchema, ChannelCallsService, StartCallInput, StartCallSchema } from '../services/calls.service';
import { MessagingModerationService, ReportMessageInput, ReportMessageSchema } from '../services/moderation.service';

const UrlQuerySchema = z.object({ disposition: z.enum(['inline', 'attachment']).default('attachment') });
const FilesQuerySchema = z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) });

/** Files in messages, huddles / calls and reporting a message (12 §22, §44, §49). Every action re-checks channel access. */
@ApiTags('Messaging · Files, calls, reports')
@ApiBearerAuth()
@Controller('messaging')
@UseGuards(JwtGuard, PermissionsGuard)
export class MessagingWorkspaceController {
    constructor(
        private readonly attachments: MessagingAttachmentsService,
        private readonly calls: ChannelCallsService,
        private readonly moderation: MessagingModerationService,
        private readonly media: CallMediaService,
    ) { }

    // --- files
    @Post('channels/:id/attachments')
    @RequirePermission('messaging.messages.post')
    @ApiConsumes('multipart/form-data')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
    @ApiOperation({ summary: 'Upload a file for a message in this channel (stored as a 17 Document); post it with attachments: [{ document_id, file_name, mime_type, size_bytes }]' })
    upload(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: IncomingFile) {
        return this.attachments.upload(ctx, id, file);
    }

    @Get('channels/:id/files')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Files shared in a channel' })
    files(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(FilesQuerySchema)) q: { limit: number }) {
        return this.attachments.channelFiles(ctx, id, q.limit);
    }

    @Get('attachments/:id/url')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Signed, short-lived URL to preview (inline) or download an attachment' })
    url(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(UrlQuerySchema)) q: { disposition: 'inline' | 'attachment' }) {
        return this.attachments.url(ctx, id, q.disposition);
    }

    // --- calls / huddles
    @Get('calls')
    @RequirePermission('messaging.channels.read')
    @ApiOperation({ summary: 'Active (default) or recent calls in channels I can read' })
    listCalls(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(CallQuerySchema)) q: CallQuery) {
        return this.calls.list(ctx, q);
    }

    @ApiOperation({ summary: 'Get a call' })
    @Get('calls/:id')
    @RequirePermission('messaging.channels.read')
    getCall(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.calls.get(ctx, id);
    }

    @Post('channels/:id/calls')
    @RequirePermission('messaging.calls.start')
    @ApiOperation({ summary: 'Start a huddle / call in a channel (or join the running one). Media: WebRTC signaled through the realtime stream (POST /calls/:id/media/join), or pass meeting_url for an external meeting.' })
    startCall(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(StartCallSchema)) dto: StartCallInput) {
        return this.calls.start(ctx, id, dto);
    }

    // --- call media (WebRTC signaling over the realtime stream; `connection_id` = this tab's realtime connection)
    @Post('calls/:id/media/join')
    @RequirePermission('messaging.calls.start')
    @ApiOperation({ summary: 'Start live audio in this tab: joins the call (same checks as join) and returns the peers to send offers to' })
    mediaJoin(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(MediaJoinSchema)) dto: MediaJoinInput) {
        return this.media.join(ctx, id, dto);
    }

    @Post('calls/:id/media/signal')
    @RequirePermission('messaging.calls.start')
    @ApiOperation({ summary: 'Relay a WebRTC offer / answer / ICE candidate to one peer of the call' })
    mediaSignal(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(MediaSignalSchema)) dto: MediaSignalInput) {
        return this.media.signal(ctx, id, dto);
    }

    @Post('calls/:id/media/state')
    @RequirePermission('messaging.calls.start')
    @ApiOperation({ summary: 'Mute / camera state of this tab, shown to the other peers' })
    mediaState(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(MediaStateSchema)) dto: MediaStateInput) {
        return this.media.state(ctx, id, dto);
    }

    @Post('calls/:id/media/leave')
    @RequirePermission('messaging.channels.read')
    @ApiOperation({ summary: 'Stop live audio in this tab (the call itself is left with POST /calls/:id/leave)' })
    mediaLeave(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(MediaLeaveSchema)) dto: MediaLeaveInput) {
        return this.media.leave(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Join a running call' })
    @Post('calls/:id/join')
    @RequirePermission('messaging.calls.start')
    join(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.calls.join(ctx, id);
    }

    @ApiOperation({ summary: 'Leave a call (it ends when the last participant leaves)' })
    @Post('calls/:id/leave')
    @RequirePermission('messaging.channels.read')
    leave(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.calls.leave(ctx, id);
    }

    @ApiOperation({ summary: 'End a call for everyone (starter or channel admin)' })
    @Post('calls/:id/end')
    @RequirePermission('messaging.calls.start')
    end(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.calls.end(ctx, id);
    }

    // --- reporting
    @Post('messages/:id/report')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Report a message to the moderators (reason: spam | abuse | sensitive_data | off_topic | other)' })
    report(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(ReportMessageSchema)) dto: ReportMessageInput) {
        return this.moderation.report(ctx, id, dto);
    }
}
