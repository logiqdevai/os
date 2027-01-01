import { Prisma, WikiAiSourceType, WikiVisibility } from 'generated/prisma';
import { AiCallTrack } from './ai-usage-tracking.interface';

/** One retrievable piece of a source document (heading-aware, ~1,200 characters, prefixed with the title). */
export interface SemanticChunk {
    chunk_index: number;
    heading_path: string | null;
    content_text: string;
}

/** A source document to (re)index: its text and the denormalised columns retrieval filters on. */
export interface SemanticSourceInput {
    organization_id: string;
    source_type: WikiAiSourceType;
    source_id: string;
    title: string;
    /** Markdown (HTML is converted first by the caller). */
    markdown: string | null;
    /** The relation column that ties the entries to their source row (cascade delete, permission filters). */
    link: { page_id: string } | { knowledge_article_id: string };
    space_id?: string | null;
    visibility?: WikiVisibility | null;
    customer_visible?: boolean;
    source_version?: number | null;
    track: AiCallTrack;
}

export interface SemanticSyncResult {
    chunks: number;
    embedded: number;
    /** Why chunks stayed without embeddings (no OpenAI connection, provider error…); null when all are embedded. */
    error: string | null;
}

/** `auto` = semantic when the organization has an embeddings connection and embedded chunks match, else keyword. */
export type SemanticSearchMode = 'auto' | 'semantic' | 'keyword';

export interface SemanticRetrieveInput {
    organization_id: string;
    source_type: WikiAiSourceType;
    query: string;
    /** Permission / visibility filter on the entries (e.g. `{ page: readablePageWhere }`), applied before ranking. */
    where: Prisma.WikiAiIndexEntryWhereInput;
    mode?: SemanticSearchMode;
    /** Chunks to return (default 6). */
    limit?: number;
    /** Lowest cosine similarity kept in semantic mode (default 0.25). */
    min_score?: number;
    track: AiCallTrack;
}

export interface SemanticHit {
    id: string;
    source_id: string;
    heading_path: string | null;
    content_text: string;
    score: number;
}

export interface SemanticRetrieveResult {
    mode: 'semantic' | 'keyword';
    hits: SemanticHit[];
    /** Why the search fell back to keyword matching (`ai_not_configured`, `index_empty`, `ai_provider_error`…); null in semantic mode or when keyword was asked for. */
    fallback_reason: string | null;
}

/**
 * A module whose records are indexed (docs pages, help-center articles). The background sweep asks it which sources
 * are missing from the index or not embedded with the organization's current model, and re-indexes them.
 */
export interface SemanticSourceProvider {
    source_type: WikiAiSourceType;
    /** Ids of indexable sources of the organization with no entries, or (when `model` is set) entries not embedded with `model`. */
    staleSourceIds(organizationId: string, model: string | null, limit: number): Promise<string[]>;
    /** Entries whose source is no longer indexable (unpublished, archived, trashed): removed by the sweep. */
    orphanWhere(organizationId: string): Prisma.WikiAiIndexEntryWhereInput;
    indexSource(organizationId: string, sourceId: string): Promise<SemanticSyncResult>;
}
