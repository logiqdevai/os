import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ModuleKey, Prisma, WikiAiSourceType, WikiSearchMode } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { OrgAiService } from '@/integrations/ai/services/org-ai.service';
import { SemanticIndexService } from '@/integrations/ai/retrieval/semantic-index.service';
import { SemanticSearchMode, SemanticSyncResult } from '@/integrations/ai/interfaces/semantic-index.interface';
import { DocsAccessService } from '../docs-access.service';
import { PublishedEvent } from '@/shared/events/interfaces/events.interface';

const TOP_K = 6;
const PAGE = WikiAiSourceType.WIKI_PAGE;

/**
 * 15 §6 — AI Q&A and semantic search over the organization's wiki, on the shared retrieval layer (SemanticIndexService).
 * Pages are chunked into WikiAiIndexEntry rows and embedded with the organization's own OpenAI key (re-indexed when a page
 * changes; missing pages are backfilled by the background sweep). Questions retrieve chunks by meaning, only from pages
 * the asker can read (DocsAccessService), and answer with numbered citations. Keyword retrieval is the fallback when no
 * embeddings connection exists or nothing is embedded yet.
 */
@Injectable()
export class DocsAiService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(DocsAiService.name);
    private readonly listener = (event: PublishedEvent) => this.onEvent(event);

    constructor(
        private readonly prisma: PrismaService,
        private readonly access: DocsAccessService,
        private readonly ai: OrgAiService,
        private readonly index: SemanticIndexService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
    ) { }

    onModuleInit() {
        this.events.bus.on('event', this.listener);
        this.index.register({
            source_type: PAGE,
            staleSourceIds: async (organizationId, model, limit) => {
                const rows = await this.prisma.wikiPage.findMany({
                    where: {
                        organization_id: organizationId, archived_at: null, deleted_at: null,
                        OR: [
                            { ai_index_entries: { none: { source_type: PAGE } } },
                            ...(model ? [{ ai_index_entries: { some: { source_type: PAGE, OR: [{ embedding_model: null }, { embedding_model: { not: model } }] } } }] : []),
                        ],
                    },
                    select: { id: true },
                    orderBy: { updated_at: 'desc' },
                    take: limit,
                });
                return rows.map((r) => r.id);
            },
            orphanWhere: () => ({ OR: [{ page_id: null }, { page: { OR: [{ archived_at: { not: null } }, { deleted_at: { not: null } }] } }] }),
            indexSource: (organizationId, pageId) => this.indexPage(organizationId, pageId),
        });
    }

    onModuleDestroy() {
        this.events.bus.off('event', this.listener);
    }

    /** Re-index a page whenever it is created, saved, moved, restored or its permissions change. */
    private onEvent(event: PublishedEvent) {
        if (!event.organization_id || !event.entity_id || !event.event_key.startsWith('docs.page.')) return;
        if (['docs.page.commented', 'docs.page.acknowledged', 'docs.page.linked'].includes(event.event_key)) return;
        const orgId = event.organization_id;
        const pageId = event.entity_id;
        setImmediate(() => void this.indexPage(orgId, pageId).catch((e) => this.logger.warn(`index ${pageId} failed: ${(e as Error).message}`)));
    }

    /** Chunk one page and (re)embed only the chunks whose text changed. Archived / deleted pages lose their entries. */
    async indexPage(organizationId: string, pageId: string): Promise<SemanticSyncResult> {
        const page = await this.prisma.wikiPage.findFirst({
            where: { id: pageId, organization_id: organizationId },
            select: { id: true, title: true, content_markdown: true, space_id: true, visibility: true, customer_visible: true, current_version_number: true, archived_at: true, deleted_at: true },
        });
        if (!page || page.archived_at || page.deleted_at) {
            await this.index.removeSource(PAGE, pageId);
            return { chunks: 0, embedded: 0, error: null };
        }
        return this.index.syncSource({
            organization_id: organizationId,
            source_type: PAGE,
            source_id: pageId,
            title: page.title,
            markdown: page.content_markdown,
            link: { page_id: pageId },
            space_id: page.space_id,
            visibility: page.visibility,
            customer_visible: page.customer_visible,
            source_version: page.current_version_number,
            track: { feature: 'docs.index', record: { type: 'wiki_page', id: pageId } },
        });
    }

    /** Index every page of the organization the caller can read (managers: all). Used by "Rebuild index". */
    async reindex(ctx: OrgContext) {
        const p = await this.access.principals(ctx);
        const pages = await this.prisma.wikiPage.findMany({ where: { ...this.access.readablePageWhere(ctx, p), archived_at: null }, select: { id: true }, take: 2000 });
        let chunks = 0;
        let embedded = 0;
        for (const pg of pages) {
            const r = await this.indexPage(ctx.organization_id, pg.id);
            chunks += r.chunks;
            embedded += r.embedded;
        }
        await this.audit.record(ctx, 'wiki_ai.reindexed', { resource_type: 'wiki_ai_index', resource_id: ctx.organization_id, metadata: { pages: pages.length, chunks, embedded } });
        return { pages: pages.length, chunks, embedded, ai_configured: await this.ai.isConfigured(ctx.organization_id) };
    }

    async status(ctx: OrgContext) {
        const where = { organization_id: ctx.organization_id, source_type: PAGE };
        const [configured, embeddings, total, embedded, pages, last] = await Promise.all([
            this.ai.isConfigured(ctx.organization_id),
            this.ai.embeddingConnection(ctx.organization_id),
            this.prisma.wikiAiIndexEntry.count({ where }),
            this.prisma.wikiAiIndexEntry.count({ where: { ...where, embedding_model: { not: null } } }),
            this.prisma.wikiAiIndexEntry.groupBy({ by: ['page_id'], where }),
            this.prisma.wikiAiIndexEntry.findFirst({ where, orderBy: { indexed_at: 'desc' }, select: { indexed_at: true } }),
        ]);
        return { ai_configured: configured, mode: embeddings && embedded ? 'semantic' : 'keyword', chunks: total, embedded_chunks: embedded, indexed_pages: pages.length, last_indexed_at: last?.indexed_at ?? null };
    }

    /**
     * Pages ranked by meaning (best chunk per page), only pages the caller can read. Used by GET /docs/search (mode
     * `auto` / `semantic`) and the docs_pages_search MCP tool. `mode` says what ran: keyword when embeddings are unavailable.
     */
    async searchPages(ctx: OrgContext, input: { q: string; readable: Prisma.WikiPageWhereInput; mode: SemanticSearchMode; limit: number }) {
        const res = await this.index.retrieve({
            organization_id: ctx.organization_id,
            source_type: PAGE,
            query: input.q,
            where: { page: input.readable },
            mode: input.mode,
            limit: input.limit * 4,
            min_score: 0.2,
            track: { feature: 'docs.search', ctx },
        });
        const best = new Map<string, (typeof res.hits)[number]>();
        for (const h of res.hits) if (!best.has(h.source_id)) best.set(h.source_id, h);
        return { mode: res.mode, fallback_reason: res.fallback_reason, pages: [...best.values()].slice(0, input.limit) };
    }

    /**
     * Answer a question from the wiki. Retrieval is semantic and restricted to pages the caller can read; the answer cites
     * them as [1], [2]… Without an AI provider (or on provider error) the best passages are returned instead.
     */
    async ask(ctx: OrgContext, input: { question: string; space_id?: string }) {
        const question = input.question.trim();
        const p = await this.access.principals(ctx);
        const readable: Prisma.WikiPageWhereInput = { ...this.access.readablePageWhere(ctx, p), archived_at: null, ...(input.space_id && { space_id: input.space_id }) };

        // Lazy first index so a fresh organization gets answers before the background sweep reaches it.
        const anyEntry = await this.prisma.wikiAiIndexEntry.findFirst({ where: { organization_id: ctx.organization_id, source_type: PAGE }, select: { id: true } });
        if (!anyEntry) {
            const pages = await this.prisma.wikiPage.findMany({ where: { organization_id: ctx.organization_id, archived_at: null, deleted_at: null }, select: { id: true }, take: 300 });
            for (const pg of pages) await this.indexPage(ctx.organization_id, pg.id).catch(() => undefined);
        }

        const conn = await this.ai.connection(ctx.organization_id);
        const res = await this.index.retrieve({ organization_id: ctx.organization_id, source_type: PAGE, query: question, where: { page: readable }, limit: TOP_K, min_score: 0.2, track: { feature: 'docs.ask', ctx } });
        const mode = res.mode;
        const scored = res.hits;

        const pageIds = [...new Set(scored.map((s) => s.source_id))];
        const pages = pageIds.length ? await this.prisma.wikiPage.findMany({ where: { id: { in: pageIds }, organization_id: ctx.organization_id }, select: { id: true, title: true, icon: true, space: { select: { id: true, name: true } } } }) : [];
        // One citation number per page, in order of first appearance.
        const citations = pageIds.map((id, i) => {
            const pg = pages.find((x) => x.id === id);
            const best = scored.find((s) => s.source_id === id)!;
            return { index: i + 1, page_id: id, title: pg?.title ?? 'Untitled', icon: pg?.icon ?? null, space: pg?.space ?? null, heading_path: best.heading_path, excerpt: best.content_text.split('\n').slice(1).join(' ').slice(0, 280), score: best.score };
        });

        let answer: string | null = null;
        let aiAvailable = !!conn;
        let reason: string | null = conn ? null : 'ai_not_configured';
        let model: string | null = null;
        if (conn && scored.length) {
            const context = scored.map((s) => `[${pageIds.indexOf(s.source_id) + 1}] ${s.content_text}`).join('\n\n---\n\n');
            const gen = await this.ai.generateText(ctx.organization_id, {
                system: 'You answer questions for employees using only the company wiki excerpts provided. Cite the excerpts you used with their numbers in square brackets, e.g. [1] or [2][3]. If the excerpts do not contain the answer, say so plainly and suggest who or which page might help. Answer in the language of the question. Be concise.',
                prompt: `Question: ${question}\n\nWiki excerpts:\n${context}`,
                track: { feature: 'docs.ask', ctx },
                maxTokens: 600,
            });
            if (gen.available) {
                answer = gen.text;
                model = gen.model;
            } else {
                aiAvailable = false;
                reason = gen.available === false ? gen.reason : null;
            }
        }

        this.prisma.wikiSearchQuery
            .create({ data: { organization_id: ctx.organization_id, membership_id: ctx.membership_id, query: question.slice(0, 200), mode: mode === 'semantic' ? WikiSearchMode.SEMANTIC : WikiSearchMode.KEYWORD, filters: { ask: true, space_id: input.space_id ?? null } as Prisma.InputJsonValue, result_count: citations.length } })
            .catch(() => undefined);
        await this.audit.record(ctx, 'wiki_ai.question_answered', { resource_type: 'wiki_ai', resource_id: ctx.organization_id, metadata: { mode, answered: !!answer, citations: citations.map((c) => c.page_id), model } });
        this.events.publish(ctx, { event_key: 'docs.ai.question_asked', module: ModuleKey.BUSINESS_DOCS, entity_kind: 'wiki_ai_question', payload: { mode, answered: !!answer, citation_count: citations.length } });

        return { question, answer, mode, ai_available: aiAvailable, reason, model, citations };
    }
}
