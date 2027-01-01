import { CommAiTaskKind, CommChannel } from 'generated/prisma';
import { z } from 'zod';

export const AI_TASKS = [CommAiTaskKind.SUBJECT_LINES, CommAiTaskKind.WRITE_EMAIL, CommAiTaskKind.WRITE_SMS, CommAiTaskKind.IMPROVE_TONE, CommAiTaskKind.TRANSLATE] as const;

export const AiGenerateSchema = z.object({
    task: z.enum(AI_TASKS).describe('What the assistant should do: `SUBJECT_LINES` (subject line ideas and a preheader), `WRITE_EMAIL` (full marketing email), `WRITE_SMS` (one SMS), `IMPROVE_TONE` (rewrite `subject` and `body` in `tone`) or `TRANSLATE` (translate `subject` and `body` into `language`).'),
    channel: z.nativeEnum(CommChannel).optional().describe('Channel the copy is for (`EMAIL` or `SMS`). Stored with the generation for your history.'),
    /** What the user wants ("announce the new support plan, friendly, 3 short paragraphs"). */
    prompt: z.string().max(4000).optional().describe('Brief in plain language, e.g. "announce the new support plan, friendly, 3 short paragraphs". Never invent facts that are not in the brief.'),
    /** Current content the assistant should work from. */
    subject: z.string().max(300).optional().describe('Current subject line the assistant should work from.'),
    body: z.string().max(50_000).optional().describe('Current content (HTML or plain text) to rewrite or translate. Only the first 20,000 characters are kept in the stored history.'),
    tone: z.enum(['friendly', 'professional', 'formal', 'enthusiastic', 'concise']).optional().describe('Desired tone of voice. The target tone for `IMPROVE_TONE`; a style hint for the other tasks.'),
    language: z.string().max(40).optional().describe('Output language, e.g. `Greek` or `de`. Defaults to the language of the brief or content; `TRANSLATE` defaults to English.'),
    campaign_id: z.string().uuid().optional().describe('Campaign the copy is for (UUID). Must exist in your organization.'),
    template_id: z.string().uuid().optional().describe('Template the copy is for (UUID). Must exist in your organization; stored with the generation.'),
});

export type AiGenerateInput = z.infer<typeof AiGenerateSchema>;

export const AiFeedbackSchema = z.object({
    accepted: z.boolean().describe('`true` when the suggestion was kept, `false` when it was discarded.'),
    campaign_id: z.string().uuid().optional().describe('Campaign that now uses the kept suggestion (UUID). Links the generation to the campaign; ignored when `accepted` is `false`.'),
});

export type AiFeedbackInput = z.infer<typeof AiFeedbackSchema>;
