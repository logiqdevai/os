import { z } from 'zod';
import { WorkItemDraftSchema } from './work-item.dto';

/** Answer of the customer-facing AI agent. */
export const AiAnswerSchema = z.object({
    answer: z.string().default(''),
    confidence: z.coerce.number().min(0).max(1).default(0),
    article_ids: z.array(z.string()).default([]),
    needs_human: z.boolean().default(false),
    reason: z.string().optional(),
});

/** Whether a customer message asks for a ticket or a task, with the draft of it. */
export const DetectWorkOutputSchema = WorkItemDraftSchema.extend({
    kind: z.enum(['TICKET', 'TASK', 'NONE']),
    confidence: z.number().min(0).max(1),
    reason: z.string().trim().max(300),
});
