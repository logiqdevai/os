import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { ZBody } from '@/modules/finance-shared/zod-body.pipe';
import { MessagesService } from '../messages/messages.service';
import { CommThreadsService, ThreadQuery, ThreadQuerySchema } from './comm-threads.service';

export const ThreadReplySchema = z.object({
    subject: z.string().max(300).optional().describe('Email subject of the follow-up. Defaults to "Re: " plus the thread subject. Ignored for SMS.'),
    body_html: z.string().max(500_000).optional().describe('HTML body of the follow-up (email only), with optional `{{variables}}`.'),
    body_text: z.string().max(100_000).optional().describe('Plain-text body: the SMS text, or the text version of an email. Generated from `body_html` when omitted.'),
    sender_identity_id: z.string().uuid().optional().describe('Sender identity to send from (UUID). Defaults to the default verified sender of the channel.'),
});
export type ThreadReplyInput = z.infer<typeof ThreadReplySchema>;

const THREAD_ID = { name: 'id', description: 'ID of the conversation thread (UUID).' };

/** Conversation threads of one-off email / SMS (11 "Communication History"). */
@ApiTags('Communications · Threads')
@ApiBearerAuth()
@Controller('communications/threads')
@UseGuards(JwtGuard, PermissionsGuard)
export class CommThreadsController {
    constructor(
        private readonly threads: CommThreadsService,
        private readonly messages: MessagesService,
    ) { }

    @Get()
    @RequirePermission('communications.messages.read')
    @ApiOperation({
        summary: 'List conversation threads',
        description: [
            'Returns a page of conversation threads, the one-off emails and SMS exchanged with one contact or address grouped by subject, newest activity first. Campaign sends are not threaded.',
            '',
            'Each thread has its channel, subject, contact and company, `visible_message_count` and `last_message` (status, recipient, times and the first 200 characters of the text). Filter by `channel`, `contact_id`, `company_id` or `project_id`; `search` matches the subject, the contact name or email, and recipient addresses. Archived threads are hidden unless you pass `archived=true`, which returns only archived ones.',
            '',
            '**Visibility.** Only threads with at least one message you may see are listed, and counts include only those messages: branch scope of `communications.messages.read` limits you to messages of your branches, without a branch, or sent or owned by you. Test sends are never included, and system notifications only for holders of `communications.settings.manage`.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ThreadQuerySchema)) query: ThreadQuery) {
        return this.threads.findAll(ctx, query);
    }

    @Get(':id')
    @ApiParam(THREAD_ID)
    @RequirePermission('communications.messages.read')
    @ApiOperation({
        summary: 'Get a conversation thread',
        description: 'Returns one thread with its contact, company and project and up to 200 of its messages, oldest first, with full content, status, delivery times, failure reason and the member who sent each. Only messages you may see are included. Answers `404` `thread_not_found` when the thread does not exist or has no message visible to you.',
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.threads.findOne(ctx, id);
    }

    @Post(':id/reply')
    @ApiParam(THREAD_ID)
    @RequirePermission('communications.messages.send')
    @ApiOperation({
        summary: 'Reply in a conversation thread',
        description: [
            'Sends a follow-up message in the thread on the same channel, to the recipient of the latest message, linked to the same contact, company and project. The new message replies to the latest message and joins the thread.',
            '',
            'For email the subject defaults to "Re: " plus the thread subject. Behaviour, errors and events are the same as sending a message: delivery happens right away, suppressed addresses are not sent to, and the result shows in `status` and `failure_reason`. Answers `404` `thread_not_found` for an unknown thread. Returns the new message.',
        ].join('\n'),
    })
    async reply(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(ThreadReplySchema)) dto: ThreadReplyInput) {
        return this.messages.replyInThread(ctx, await this.threads.findOne(ctx, id), dto);
    }

    @ApiOperation({
        summary: 'Archive a conversation thread',
        description: 'Archives the thread so it is hidden from the default thread list. Its messages stay in the message log, and new messages to the same contact and subject start a new thread instead of joining this one. Restorable at any time. Records an audit event and emits `communications.thread.archived`.',
    })
    @ApiParam(THREAD_ID)
    @Post(':id/archive')
    @RequirePermission('communications.messages.archive')
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.threads.archive(ctx, id, true);
    }

    @ApiOperation({
        summary: 'Restore an archived conversation thread',
        description: 'Brings an archived thread back to the thread list. Records an audit event and emits `communications.thread.restored`.',
    })
    @ApiParam(THREAD_ID)
    @Post(':id/restore')
    @RequirePermission('communications.messages.archive')
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.threads.archive(ctx, id, false);
    }
}
