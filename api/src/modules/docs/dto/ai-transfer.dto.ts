import { z } from 'zod';

/** 15 §6 — question for AI Q&A (REST body and MCP tool input). */
export const AskDocsSchema = z.object({
    question: z.string().trim().min(3).max(1000).describe('The question in natural language (3 to 1,000 characters).'),
    space_id: z.string().uuid().optional().describe('Only search pages in this space (UUID).'),
});
export type AskDocsInput = z.infer<typeof AskDocsSchema>;

/** 15 §2 — Markdown export of one page, a page with its sub-pages, or a whole space. */
export const ExportDocsSchema = z
    .object({
        scope: z.enum(['PAGE', 'SUBTREE', 'SPACE']).default('SUBTREE').describe('`PAGE`: one page. `SUBTREE` (default): a page and all its sub-pages. `SPACE`: every page of a space.'),
        page_id: z.string().uuid().optional().describe('ID of the page to export (UUID). Required for `PAGE` and `SUBTREE`.'),
        space_id: z.string().uuid().optional().describe('ID of the space to export (UUID). Required for `SPACE`.'),
    })
    .refine((v) => (v.scope === 'SPACE' ? !!v.space_id : !!v.page_id), { message: 'SPACE exports need space_id; PAGE / SUBTREE exports need page_id' });
export type ExportDocsInput = z.infer<typeof ExportDocsSchema>;

/** Multipart fields of POST /docs/import (the file is the "file" part). */
export const ImportDocsSchema = z.object({
    space_id: z.string().uuid().describe('ID of the space to import into (UUID).'),
    parent_page_id: z.preprocess((v) => (v === '' ? undefined : v), z.string().uuid().optional()).describe('ID of the page to import under (UUID). Omit or send an empty value for the top level.'),
});
export type ImportDocsInput = z.infer<typeof ImportDocsSchema>;
