import { z } from 'zod';

/** What the model returns for the board AI actions (21 §14). */
const STICKY_COLORS = ['yellow', 'blue', 'green', 'pink', 'orange', 'purple', 'gray'] as const;

export const StickiesOutputSchema = z.object({
    title: z.string().min(1).max(120).describe('Short topic of the brainstorm'),
    ideas: z.array(z.object({ text: z.string().min(1).max(300), color: z.enum(STICKY_COLORS).optional() })).min(1).max(40),
});

export const SummaryOutputSchema = z.object({
    summary: z.string().min(1).max(4000).describe('Overall summary, 3-6 sentences'),
    themes: z.array(z.object({
        title: z.string().min(1).max(120).describe('Theme title'),
        sticky_ids: z.array(z.string()).max(400).describe('Ids of the notes in this theme, copied from the input'),
        summary: z.string().min(1).max(1500).describe('One paragraph about this theme'),
    })).max(15).describe('2-8 theme objects'),
    proposed_tasks: z.array(z.object({ title: z.string().min(1).max(200), description: z.string().max(1500) })).max(15),
});
