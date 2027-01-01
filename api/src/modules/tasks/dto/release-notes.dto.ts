import { z } from 'zod';

export const PublishReleaseNotesSchema = z.object({ notes: z.string().trim().min(1).max(50_000).describe('Final release notes in Markdown (up to 50,000 characters), usually an edited AI draft.') });

export type PublishReleaseNotesInput = z.infer<typeof PublishReleaseNotesSchema>;

export const ReleaseIdToolSchema = z.object({ id: z.string().uuid() });

export const PublishReleaseNotesToolSchema = PublishReleaseNotesSchema.extend({ id: z.string().uuid() });
