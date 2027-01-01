import { Injectable, Logger } from '@nestjs/common';
import { Prisma, WikiAiIndexStatus, WikiAiSourceType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { RedisService } from '@/core/databases/redis/redis.service';
import { sha256 } from '@/shared/utils/crypto/hash.utils';
import { cosineSimilarity, OrgAiService } from '../services/org-ai.service';
import { chunkMarkdown, keywordTerms } from './chunking.utils';
import { SemanticHit, SemanticRetrieveInput, SemanticRetrieveResult, SemanticSourceInput, SemanticSourceProvider, SemanticSyncResult } from '../interfaces/semantic-index.interface';

/** Candidate chunks scored per semantic query (cosine similarity is computed in the API: no pgvector on the database). */
const MAX_CANDIDATES = 5000;
const KEYWORD_CANDIDATES = 400;
/** Sources re-indexed per organization and source type in one sweep. */
const SWEEP_BATCH = 25;
/** After an embedding failure the organization is skipped by the sweep for this long (no retry storm on a bad key). */
const FAILURE_BACKOFF_MS = 60 * 60_000;

/**
 * Shared retrieval layer (RAG) for every AI feature that answers from the organization's own knowledge: Docs pages
 * (15 §6) and help-center articles (13 §6). Sources are split into heading-aware chunks (WikiAiIndexEntry) and embedded
 * with the organization's OpenAI connection (BYOK, usage tracked); retrieval ranks chunks by cosine similarity to the
 * query embedding, after a permission / visibility filter the caller passes. It falls back to keyword matching only when
 * the organization has no embeddings connection, the provider fails, or nothing is embedded yet.
 *
 * Vectors are stored as `Float[]` and compared in the API: the staging/production Postgres has no pgvector extension.
 * Modules register a SemanticSourceProvider; the background sweep (SemanticIndexJobs) backfills and re-embeds sources
 * that are missing or were embedded with another model, and drops entries of sources that left the index.
 */
@Injectable()
export class SemanticIndexService {
    private readonly logger = new Logger(SemanticIndexService.name);
    private readonly providers = new Map<WikiAiSourceType, SemanticSourceProvider>();
    private readonly backoff = new Map<string, number>();
    private sweeping = false;

    constructor(
        private readonly prisma: PrismaService,
        private readonly ai: OrgAiService,
        private readonly redis: RedisService,
    ) { }

    register(provider: SemanticSourceProvider) {
        this.providers.set(provider.source_type, provider);
    }

    /** Chunk one source and (re)embed only the chunks whose text changed or that lack a vector of the current model. */
    async syncSource(input: SemanticSourceInput): Promise<SemanticSyncResult> {
        const { organization_id, source_type, source_id } = input;
        const chunks = chunkMarkdown(input.title, input.markdown);
        const existing = await this.prisma.wikiAiIndexEntry.findMany({ where: { source_type, source_id }, select: { chunk_index: true, content_hash: true, embedding: true, embedding_model: true } });
        const byIndex = new Map(existing.map((e) => [e.chunk_index, e]));
        const conn = await this.ai.embeddingConnection(organization_id);
        const toEmbed = conn
            ? chunks.filter((c) => {
                const e = byIndex.get(c.chunk_index);
                return !e || e.content_hash !== sha256(c.content_text) || !e.embedding.length || e.embedding_model !== conn.embedding_model;
            })
            : [];
        let vectors = new Map<number, number[]>();
        let model: string | null = null;
        let error: string | null = conn ? null : 'ai_not_configured';
        if (toEmbed.length) {
            const res = await this.ai.embed(organization_id, toEmbed.map((c) => c.content_text), input.track);
            if (res.available) {
                vectors = new Map(toEmbed.map((c, i) => [c.chunk_index, res.vectors[i]]));
                model = res.model;
            } else if (res.available === false) {
                error = res.message;
            }
        }
        const now = new Date();
        await this.prisma.$transaction([
            this.prisma.wikiAiIndexEntry.deleteMany({ where: { source_type, source_id, chunk_index: { gte: chunks.length } } }),
            ...chunks.map((c) => {
                const prev = byIndex.get(c.chunk_index);
                const h = sha256(c.content_text);
                const vector = vectors.get(c.chunk_index);
                const keep = !vector && prev && prev.content_hash === h ? prev : null;
                const data = {
                    heading_path: c.heading_path,
                    content_text: c.content_text,
                    content_hash: h,
                    token_count: Math.ceil(c.content_text.length / 4),
                    embedding: vector ?? keep?.embedding ?? [],
                    embedding_model: vector ? model : keep?.embedding_model ?? null,
                    space_id: input.space_id ?? null,
                    visibility: input.visibility ?? null,
                    customer_visible: input.customer_visible ?? false,
                    source_version: input.source_version ?? null,
                    status: WikiAiIndexStatus.INDEXED,
                    indexed_at: now,
                    error,
                };
                return this.prisma.wikiAiIndexEntry.upsert({
                    where: { source_type_source_id_chunk_index: { source_type, source_id, chunk_index: c.chunk_index } },
                    create: { organization_id, source_type, source_id, ...input.link, chunk_index: c.chunk_index, ...data },
                    update: data,
                });
            }),
        ]);
        return { chunks: chunks.length, embedded: vectors.size, error: vectors.size === toEmbed.length && conn ? null : error };
    }

    async removeSource(sourceType: WikiAiSourceType, sourceId: string) {
        await this.prisma.wikiAiIndexEntry.deleteMany({ where: { source_type: sourceType, source_id: sourceId } });
    }

    /**
     * Rank chunks for a query. Semantic by default: the query is embedded with the organization's OpenAI connection and
     * compared with every permitted chunk embedded with the same model. Keyword matching is used only when asked for, or
     * as the fallback (no embeddings connection, provider error, nothing embedded yet); `fallback_reason` says why.
     */
    async retrieve(input: SemanticRetrieveInput): Promise<SemanticRetrieveResult> {
        const limit = input.limit ?? 6;
        const query = input.query.trim();
        const base: Prisma.WikiAiIndexEntryWhereInput = { AND: [{ organization_id: input.organization_id, source_type: input.source_type }, input.where] };
        let fallback: string | null = null;
        if (input.mode !== 'keyword' && query) {
            const conn = await this.ai.embeddingConnection(input.organization_id);
            if (!conn) fallback = 'ai_not_configured';
            else if (!(await this.prisma.wikiAiIndexEntry.findFirst({ where: { AND: [base, { embedding_model: conn.embedding_model }] }, select: { id: true } }))) fallback = 'index_empty';
            else {
                const qv = await this.ai.embed(input.organization_id, [query], input.track);
                if (qv.available === false) fallback = qv.reason;
                else {
                    const candidates = await this.prisma.wikiAiIndexEntry.findMany({
                        where: { AND: [base, { embedding_model: qv.model }] },
                        select: { id: true, source_id: true, heading_path: true, content_text: true, embedding: true },
                        take: MAX_CANDIDATES,
                    });
                    const min = input.min_score ?? 0.25;
                    const hits = candidates
                        .map((c) => ({ id: c.id, source_id: c.source_id, heading_path: c.heading_path, content_text: c.content_text, score: round(cosineSimilarity(qv.vectors[0], c.embedding)) }))
                        .filter((c) => c.score >= min)
                        .sort((a, b) => b.score - a.score)
                        .slice(0, limit);
                    return { mode: 'semantic', hits, fallback_reason: null };
                }
            }
        }
        return { mode: 'keyword', hits: await this.keyword(base, query, limit), fallback_reason: input.mode === 'keyword' ? null : fallback };
    }

    private async keyword(base: Prisma.WikiAiIndexEntryWhereInput, query: string, limit: number): Promise<SemanticHit[]> {
        const words = keywordTerms(query);
        if (!words.length) return [];
        const candidates = await this.prisma.wikiAiIndexEntry.findMany({
            where: { AND: [base, { OR: words.map((w) => ({ content_text: { contains: w, mode: 'insensitive' as const } })) }] },
            select: { id: true, source_id: true, heading_path: true, content_text: true },
            take: KEYWORD_CANDIDATES,
        });
        return candidates
            .map((c) => {
                const text = c.content_text.toLowerCase();
                const hits = words.filter((w) => text.includes(w));
                const freq = hits.reduce((n, w) => n + text.split(w).length - 1, 0);
                return { ...c, score: round(hits.length / words.length + Math.min(freq, 20) / 100) };
            })
            .sort((a, b) => b.score - a.score)
            .slice(0, limit);
    }

    /**
     * Background backfill (SemanticIndexJobs): per organization and registered source type, drop entries of sources that
     * left the index, then index sources that have no entries or are not embedded with the current model. One run at a
     * time across API instances (Redis window); organizations whose provider failed are skipped for an hour.
     */
    async sweep() {
        if (this.sweeping || !this.providers.size) return;
        const runs = await this.redis.hit('semantic-index:sweep', 240);
        if (runs !== null && runs > 1) return;
        this.sweeping = true;
        try {
            const orgs = await this.prisma.organization.findMany({ select: { id: true } });
            for (const org of orgs) {
                if ((this.backoff.get(org.id) ?? 0) > Date.now()) continue;
                try {
                    await this.sweepOrganization(org.id);
                } catch (error) {
                    this.logger.warn(`semantic index sweep of organization ${org.id} failed: ${(error as Error).message}`);
                }
            }
        } finally {
            this.sweeping = false;
        }
    }

    private async sweepOrganization(organizationId: string) {
        const conn = await this.ai.embeddingConnection(organizationId);
        for (const provider of this.providers.values()) {
            await this.prisma.wikiAiIndexEntry.deleteMany({ where: { AND: [{ organization_id: organizationId, source_type: provider.source_type }, provider.orphanWhere(organizationId)] } });
            const ids = await provider.staleSourceIds(organizationId, conn?.embedding_model ?? null, SWEEP_BATCH);
            for (const id of ids) {
                const res = await provider.indexSource(organizationId, id);
                if (conn && res.error) {
                    this.logger.warn(`embedding ${provider.source_type} ${id} failed; organization ${organizationId} paused for an hour: ${res.error}`);
                    this.backoff.set(organizationId, Date.now() + FAILURE_BACKOFF_MS);
                    return;
                }
            }
        }
    }
}

const round = (n: number) => Math.round(n * 1000) / 1000;
