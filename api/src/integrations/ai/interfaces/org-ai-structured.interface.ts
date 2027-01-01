import { OrgAiProvider } from './org-ai.interface';

export type OrgAiObjectResult<T> =
    | { available: true; object: T; model: string; provider: OrgAiProvider; connection_id: string; input_tokens: number | null; output_tokens: number | null; cost: number | null; latency_ms: number }
    | { available: false; reason: 'ai_not_configured' | 'ai_provider_error' | 'ai_spend_limit_reached'; message: string };

/** A file the model reads next to the prompt: a PDF (document) or an image (PNG, JPEG, GIF, WebP). */
export interface OrgAiFile {
    data: Buffer;
    mediaType: string;
    filename?: string;
}
