import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { MessagesService } from './messages.service';
import { MessageQuery, MessageQuerySchema, SendMessageDto } from './dto/message.dto';

const MESSAGE_ID = { name: 'id', description: 'ID of the message (UUID).' };

@ApiTags('Communications · Messages')
@ApiBearerAuth()
@Controller('communications/messages')
@UseGuards(JwtGuard, PermissionsGuard)
export class MessagesController {
    constructor(private readonly messages: MessagesService) { }

    @Get()
    @RequirePermission('communications.messages.read')
    @ApiOperation({
        summary: 'List messages',
        description: [
            'Returns a page of the message log: every email and SMS the organization sent or drafted, whether one-off, campaign, transactional or automated. Newest first by default.',
            '',
            '**Filters.** `channel`, `source`, `campaign_id`, `contact_id`, `company_id` and `project_id`; `kind` and `status` take one or more values separated by commas. `from` and `to` filter on creation time and accept a date (`YYYY-MM-DD`, whole UTC day) or a date-time. `search` matches the subject, recipient address, recipient name and text body. Test sends are hidden unless `include_tests=true`; archived messages are hidden unless `archived=true`, which returns only archived ones. Sort with `order_by` set to `created_at`, `sent_at` or `scheduled_at`.',
            '',
            'Each item has the status, recipient, sender, delivery times, open and click counts, failure reason and the linked campaign, contact and company.',
            '',
            '**Visibility.** At organization scope of `communications.messages.read` you see every message; at branch scope, messages of your branches, messages without a branch and messages you sent or own. System notification messages are only listed for holders of `communications.settings.manage`.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(MessageQuerySchema)) query: MessageQuery) {
        return this.messages.findAll(ctx, query);
    }

    @Get(':id')
    @ApiParam(MESSAGE_ID)
    @RequirePermission('communications.messages.read')
    @ApiOperation({
        summary: 'Get a message',
        description: 'Returns one message with its full content, recipients, attachments, linked records, sender identity, template, campaign, contact, company, project and the ordered list of delivery events (sent, delivered, opened, clicked, bounced and so on, with the clicked URL, bounce type and failure reason where relevant). Answers `404` `message_not_found` when the message does not exist or is outside your visibility.',
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.findOne(ctx, id);
    }

    @Post()
    @RequirePermission('communications.messages.create')
    @ApiOperation({
        summary: 'Send a message',
        description: [
            'Composes a one-off email or SMS to one recipient and sends it now, schedules it for `scheduled_at`, or saves it as a draft with `send: false`. Sending or scheduling also requires `communications.messages.send`; without it the call answers `403` `permission_denied` (drafts are still allowed).',
            '',
            '**Recipient.** Give `to_address`, or a `contact_id` whose email (or mobile, then phone, for SMS) is used. A contact also supplies personalization values and links the message to the contact and their company.',
            '',
            '**Content.** Write `subject` and `body_html` or `body_text`, or pass `template_id` to use the published version of a template (fields you send override it). `{{variables}}` are filled in before saving. Email needs a subject (`400` `subject_required`) and every message needs content (`400` `body_required`). Without `sender_identity_id`, the default verified sender for the channel is used.',
            '',
            '**Threads.** The message joins a conversation thread: the thread of `in_reply_to_message_id`, or the open thread with the same contact or address and subject (SMS: one thread per contact or number).',
            '',
            'Delivery happens right away; suppressed addresses are not sent to and the result shows in `status` and `failure_reason` instead of an error. `CUSTOMER` messages are blocked by any suppression, `TRANSACTIONAL` ones only by suppressions that block transactional mail.',
            '',
            'Other errors: `400` `invalid_address`, `schedule_in_past`, `template_channel_mismatch`, `template_not_published`; `404` for an unknown contact, company, project, template or sender identity. Records an audit event and emits `communications.message.sent`, `communications.message.scheduled` or `communications.message.drafted`. Returns the message as the get endpoint does.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: SendMessageDto) {
        return this.messages.create(ctx, dto);
    }

    @Post(':id/send')
    @ApiParam(MESSAGE_ID)
    @RequirePermission('communications.messages.send')
    @ApiOperation({
        summary: 'Send a draft message',
        description: 'Sends a message saved as a `DRAFT`. When the draft has a future `scheduled_at` it is scheduled instead of sent right away. Delivery results appear in `status` and `failure_reason`. Answers `409` `message_not_draft` for any other status. Records a sensitive audit event and emits `communications.message.sent`.',
    })
    send(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.send(ctx, id);
    }

    @Post(':id/resend')
    @ApiParam(MESSAGE_ID)
    @RequirePermission('communications.messages.send')
    @ApiOperation({
        summary: 'Resend a message',
        description: 'Sends a `FAILED`, `BOUNCED` or `CANCELLED` message again as a new message with the same content, recipient and thread, leaving the original untouched for the record. Returns the new message. Suppressions still apply, so a hard-bounced address is blocked until you remove its suppression. Answers `409` `message_not_resendable` for other statuses. Records a sensitive audit event and emits `communications.message.sent`.',
    })
    resend(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.resend(ctx, id);
    }

    @Post(':id/cancel')
    @ApiParam(MESSAGE_ID)
    @RequirePermission('communications.messages.send')
    @ApiOperation({
        summary: 'Cancel a message',
        description: 'Cancels a message that is `SCHEDULED`, `QUEUED` or still a `DRAFT`, so it is never sent. Answers `409` `message_not_cancellable` when sending already started or finished. Records an audit event and emits `communications.message.cancelled`.',
    })
    cancel(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.cancel(ctx, id);
    }

    @ApiOperation({
        summary: 'Archive a message',
        description: 'Archives a message so it is hidden from the default message log. It is kept with its delivery history and can be restored at any time. Records an audit event and emits `communications.message.archived`.',
    })
    @ApiParam(MESSAGE_ID)
    @Post(':id/archive')
    @RequirePermission('communications.messages.archive')
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.archive(ctx, id, true);
    }

    @ApiOperation({
        summary: 'Restore an archived message',
        description: 'Brings an archived message back to the message log. Records an audit event and emits `communications.message.restored`.',
    })
    @ApiParam(MESSAGE_ID)
    @Post(':id/restore')
    @RequirePermission('communications.messages.archive')
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.archive(ctx, id, false);
    }
}
