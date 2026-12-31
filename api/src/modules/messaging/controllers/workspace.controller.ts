import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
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

const UrlQuerySchema = z.object({ disposition: z.enum(['inline', 'attachment']).default('attachment').describe('`inline` for a URL a browser can display (previews), `attachment` (default) for a download. Downloads are audited.') });
const FilesQuerySchema = z.object({ limit: z.coerce.number().int().min(1).max(200).default(50).describe('Maximum number of files to return (1–200, default 50).') });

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
    @ApiBody({
        description: 'Multipart form with one file in the `file` field.',
        schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary', description: 'The file to attach. For end-to-end encrypted messages, upload the file already encrypted by the client.' } } },
    })
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
    @ApiParam({ name: 'id', description: 'ID of the channel or conversation the file is for (UUID).' })
    @ApiOperation({
        summary: 'Upload a file for a message',
        description: [
            'Uploads one file (multipart field `file`) and stores it as a document attached to the channel (filed under the project when the channel belongs to one). Then post a message with `attachments: [{ document_id, file_name, mime_type, size_bytes }]` using the values returned here: `document_id`, `file_name`, `mime_type`, `size_bytes` and the detected `kind`.',
            '',
            'You must be allowed to post in the channel (same rules as posting a message). The organization file policy may limit the size (`413` `file_too_large`) and block extensions (`400` `file_type_blocked`); the platform limit is 200 MB. `400` `file_required` when no file was sent.',
            '',
            'For end-to-end encrypted messages, encrypt the file in the client before uploading: the server stores the bytes exactly as received.',
        ].join('\n'),
    })
    upload(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: IncomingFile) {
        return this.attachments.upload(ctx, id, file);
    }

    @Get('channels/:id/files')
    @RequirePermission('messaging.messages.read')
    @ApiParam({ name: 'id', description: 'ID of the channel or conversation (UUID).' })
    @ApiOperation({
        summary: 'List files in a channel',
        description: 'Returns the files attached to sent, non-deleted messages of a channel, newest first. Each file has its attachment `id`, `message_id`, `document_id`, `kind`, `file_name`, `mime_type`, `size_bytes`, `created_at`, the thread root (`parent_message_id`) and the `author`. Files of end-to-end encrypted messages are listed as "Encrypted file": their real name and type are inside the ciphertext.',
    })
    files(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(FilesQuerySchema)) q: { limit: number }) {
        return this.attachments.channelFiles(ctx, id, q.limit);
    }

    @Get('attachments/:id/url')
    @RequirePermission('messaging.messages.read')
    @ApiParam({ name: 'id', description: 'ID of the message attachment (UUID), from the message `attachments` list.' })
    @ApiOperation({
        summary: 'Get a download URL for an attachment',
        description: [
            'Returns a signed, short-lived URL for a file attached to a message you can read. Use `disposition=inline` for previews and `attachment` (default) for downloads; downloads record the `message.attachment_downloaded` audit event.',
            '',
            '`404` `attachment_not_found` when the message is deleted or in a channel you cannot read. Files of encrypted messages are returned as stored, still encrypted; decrypt them with the key carried in the message.',
        ].join('\n'),
    })
    url(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(UrlQuerySchema)) q: { disposition: 'inline' | 'attachment' }) {
        return this.attachments.url(ctx, id, q.disposition);
    }

    // --- calls / huddles
    @Get('calls')
    @RequirePermission('messaging.channels.read')
    @ApiOperation({
        summary: 'List calls',
        description: [
            'Returns calls and huddles in channels you can read, most recently started first. `status=active` (default) lists calls that are ringing or in progress; `recent` lists finished ones. Filter by `channel_id`.',
            '',
            'Each call includes its channel, who started it, the participants, `active_participant_ids` and `live`. The response also tells you whether calls are enabled for the organization (`calls_enabled`), the configured `provider`, and the media limits (`media.kind` `webrtc_mesh`, `media.max_peers`).',
        ].join('\n'),
    })
    listCalls(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(CallQuerySchema)) q: CallQuery) {
        return this.calls.list(ctx, q);
    }

    @ApiOperation({
        summary: 'Get a call',
        description: 'Returns one call with its channel, starter, participants, `active_participant_ids` and `live` flag. `404` `call_not_found` when the call is in a channel you cannot read.',
    })
    @Get('calls/:id')
    @RequirePermission('messaging.channels.read')
    @ApiParam({ name: 'id', description: 'ID of the call (UUID).' })
    getCall(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.calls.get(ctx, id);
    }

    @Post('channels/:id/calls')
    @RequirePermission('messaging.calls.start')
    @ApiParam({ name: 'id', description: 'ID of the channel or conversation to call in (UUID).' })
    @ApiOperation({
        summary: 'Start a call in a channel',
        description: [
            'Starts a huddle (default), voice or video call in a channel you are a member of. If a call is already running there, you join it instead and get that call back.',
            '',
            '**Media.** Without `meeting_url`, audio and video are peer-to-peer WebRTC for up to 6 people, set up with the call media endpoints and signaled over the realtime stream; the server never sees the media. With `meeting_url` the call points to an external meeting (Meet, Zoom, Teams) and its provider is `external`.',
            '',
            '`403` `calls_disabled` when calls are turned off for the organization; `403` `channel_archived`. Posts a system message, records the `messaging.call.started` audit event, emits `messaging.call.started` (participants of direct and group messages are notified) and pushes `call.updated` to members.',
        ].join('\n'),
    })
    startCall(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(StartCallSchema)) dto: StartCallInput) {
        return this.calls.start(ctx, id, dto);
    }

    // --- call media (WebRTC signaling over the realtime stream; `connection_id` = this tab's realtime connection)
    @Post('calls/:id/media/join')
    @RequirePermission('messaging.calls.start')
    @ApiParam({ name: 'id', description: 'ID of the call (UUID).' })
    @ApiOperation({
        summary: 'Join call media on a connection',
        description: [
            'Starts live audio (and optionally camera) for one realtime connection, that is one browser tab. It joins the call first, with the same checks as the join endpoint, then returns your `peer_id`, the `ice_servers` to use and the `peers` already connected (with their mute and camera state); send each of them a WebRTC offer through the signal endpoint.',
            '',
            'Media is limited to 6 peers: when the call is full you get `ok: false` with code `call_full`, and you stay listed as a participant. Joining leaves the media of any other call on the same connection. Other peers receive `call.peer.joined`.',
            '',
            'Errors: `400` `realtime_connection_invalid` when the connection is not yours; `409` `call_ended`; `403` `calls_disabled`.',
        ].join('\n'),
    })
    mediaJoin(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(MediaJoinSchema)) dto: MediaJoinInput) {
        return this.media.join(ctx, id, dto);
    }

    @Post('calls/:id/media/signal')
    @RequirePermission('messaging.calls.start')
    @ApiParam({ name: 'id', description: 'ID of the call (UUID).' })
    @ApiOperation({
        summary: 'Relay a WebRTC signal to a peer',
        description: 'Forwards a WebRTC session `description` (offer, answer, pranswer or rollback) or an ICE `candidate` to one peer of the call (`to`). It arrives as a `messaging.call.signal` event on that peer\'s realtime connection; nothing is stored. Both connections must be in the call\'s media (`400` `call_peer_not_found`) and yours must belong to you (`400` `realtime_connection_invalid`).',
    })
    mediaSignal(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(MediaSignalSchema)) dto: MediaSignalInput) {
        return this.media.signal(ctx, id, dto);
    }

    @Post('calls/:id/media/state')
    @RequirePermission('messaging.calls.start')
    @ApiParam({ name: 'id', description: 'ID of the call (UUID).' })
    @ApiOperation({
        summary: 'Update my call media state',
        description: 'Shares the mute and camera state of one connection with the other peers as a `call.peer.state` event. Returns `ok: false` when that connection has not joined the call\'s media.',
    })
    mediaState(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(MediaStateSchema)) dto: MediaStateInput) {
        return this.media.state(ctx, id, dto);
    }

    @Post('calls/:id/media/leave')
    @RequirePermission('messaging.channels.read')
    @ApiParam({ name: 'id', description: 'ID of the call (UUID).' })
    @ApiOperation({
        summary: 'Leave call media on a connection',
        description: 'Stops live audio and video on one connection; the other peers receive `call.peer.left`. This does not leave the call itself: use the leave-call endpoint for that. When the last connection on which you had joined the media closes, you leave the call automatically.',
    })
    mediaLeave(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(MediaLeaveSchema)) dto: MediaLeaveInput) {
        return this.media.leave(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Join a call',
        description: 'Adds you as a participant of a running call in a channel you are a member of. If you are already in the call it is returned unchanged. `409` `call_ended`; `403` `calls_disabled`. Records the `messaging.call.joined` audit event and pushes `call.updated` to members.',
    })
    @Post('calls/:id/join')
    @RequirePermission('messaging.calls.start')
    @ApiParam({ name: 'id', description: 'ID of the call (UUID).' })
    join(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.calls.join(ctx, id);
    }

    @ApiOperation({
        summary: 'Leave a call',
        description: 'Removes you from a call and stops your media connections in it. When the last participant leaves, the call ends: a system message with the duration is posted, the `messaging.call.ended` audit event is recorded and the event of the same name is emitted. Leaving a call that already ended returns it unchanged.',
    })
    @Post('calls/:id/leave')
    @RequirePermission('messaging.channels.read')
    @ApiParam({ name: 'id', description: 'ID of the call (UUID).' })
    leave(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.calls.leave(ctx, id);
    }

    @ApiOperation({
        summary: 'End a call for everyone',
        description: 'Ends a running call for all participants. Only the person who started it, a channel owner or admin, or a holder of `messaging.channels.manage` can do this (`403` `call_end_denied`). Records the duration, posts a system message, records the `messaging.call.ended` audit event and emits the event of the same name. Ending an ended call returns it unchanged.',
    })
    @Post('calls/:id/end')
    @RequirePermission('messaging.calls.start')
    @ApiParam({ name: 'id', description: 'ID of the call (UUID).' })
    end(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.calls.end(ctx, id);
    }

    // --- reporting
    @Post('messages/:id/report')
    @RequirePermission('messaging.messages.read')
    @ApiParam({ name: 'id', description: 'ID of the message to report (UUID).' })
    @ApiOperation({
        summary: 'Report a message',
        description: [
            'Sends a message to the moderation queue with a `reason` (`spam`, `abuse`, `sensitive_data`, `off_topic`, `other`) and optional `details`. If you already have an open report on the message, that report is returned with `duplicate: true`. You cannot report your own message (`400` `report_own_message`) or a deleted one (`400` `message_deleted`). Only delivered messages can be reported: someone else\'s scheduled or unsent message answers `404` `message_not_found`.',
            '',
            '**Encrypted messages.** The server cannot read them, so moderators see nothing unless you disclose it: send the text your client decrypted as `disclosed_plaintext` with the sender\'s signature as `disclosed_signature`. The server checks the signature against the sender\'s signing key and shows moderators whether the disclosure is verified. Disclosing a plain message answers `400` `report_disclosure_not_encrypted`.',
            '',
            'Records the `message.reported` audit event and emits `messaging.message.reported` (without message content). Returns `id`, `status` and `duplicate`.',
        ].join('\n'),
    })
    report(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(ReportMessageSchema)) dto: ReportMessageInput) {
        return this.moderation.report(ctx, id, dto);
    }
}
