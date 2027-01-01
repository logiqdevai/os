import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';
import { z } from 'zod';
import { SupportAiSuggestionKind, SupportAiSuggestionStatus } from 'generated/prisma';
import { WorkTaskFieldsSchema, WorkTicketFieldsSchema } from './work-item.dto';
import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, MinLength, MaxLength, IsIn, IsObject } from 'class-validator';

export const SuggestionQuerySchema = BaseListQuerySchema.extend({
    status: z.nativeEnum(SupportAiSuggestionStatus).optional().default('PENDING').describe('Only suggestions in this review state. Default: `PENDING`.'),
    kind: z.nativeEnum(SupportAiSuggestionKind).optional().describe('Only suggestions of this kind.'),
    conversation_id: z.string().uuid().optional().describe('Only suggestions on this support conversation.'),
    ticket_id: z.string().uuid().optional().describe('Only suggestions on this ticket.'),
});

export type SuggestionQuery = z.infer<typeof SuggestionQuerySchema>;

export const AcceptSuggestionSchema = z.object({
    /** Edited reply text (REPLY / REWRITE / TRANSLATION); defaults to the suggested text. */
    body: z.string().trim().min(1).max(50000).optional(),
    /** REPLY: send as a public reply (default) or keep it as an internal note. */
    as: z.enum(['AGENT', 'INTERNAL_NOTE']).optional(),
    note: z.string().max(1000).optional(),
    /** TICKET_CREATION / TASK_CREATION: fields edited before creating (default: the proposal's). */
    work: z.object({
        task: WorkTaskFieldsSchema.partial().optional().describe('TASK_CREATION: task fields edited before creating, as for `POST /tasks`.'),
        ticket: WorkTicketFieldsSchema.partial().optional().describe('TICKET_CREATION: ticket fields edited before creating, as for `POST /support/tickets`.'),
    }).optional().describe('TICKET_CREATION / TASK_CREATION: fields edited before creating (default: the proposal\'s).'),
});

export type AcceptSuggestionInput = z.infer<typeof AcceptSuggestionSchema>;

export const RejectSuggestionSchema = z.object({ note: z.string().max(1000).optional() });

export class ReviewSuggestionDto {
    @ApiProperty({ description: '`true` when the suggestion was used, `false` when it was ignored.' })
    @IsBoolean()
    accepted: boolean;
}

export class AcceptSuggestionDto {
    @ApiProperty({ required: false, description: 'Edited text to use instead of the suggested text. Message suggestions only; when it differs, the suggestion is recorded as corrected.' })
    @IsOptional()
    @IsString()
    @MinLength(1)
    @MaxLength(50000)
    body?: string;

    @ApiProperty({ required: false, enum: ['AGENT', 'INTERNAL_NOTE'], description: 'Message suggestions: `AGENT` sends the text to the customer as a public reply (default); `INTERNAL_NOTE` posts it as a private note.' })
    @IsOptional()
    @IsIn(['AGENT', 'INTERNAL_NOTE'])
    as?: 'AGENT' | 'INTERNAL_NOTE';

    @ApiProperty({ required: false, description: 'Review note stored with the suggestion.' })
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    note?: string;

    @ApiProperty({ required: false, description: 'Ticket and task proposals: fields to change before creating. `task` takes the fields of `POST /tasks` (title, description, team, status, type, priority, assignees, labels, project, due date, estimate…); `ticket` those of `POST /support/tickets` (subject, description, type, priority, category, inbox, assignee, customer, requester, project, team). Fields left out keep the proposed values.', example: { task: { title: 'Export fails for large invoices', priority: 'HIGH', assignee_ids: ['5b1c2d3e-0000-4000-8000-000000000001'] } } })
    @IsOptional()
    @IsObject()
    work?: Record<string, unknown>;
}

export class RejectSuggestionDto {
    @ApiProperty({ required: false, description: 'Why the suggestion was rejected; stored with it.' })
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    note?: string;
}
