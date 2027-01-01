import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { KnowledgeVisibility, Prisma, WikiAiSourceType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { EventsService } from '@/shared/events/events.service';
import { PublishedEvent } from '@/shared/events/interfaces/events.interface';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { richTextToMarkdown } from '@/shared/utils/text/markdown-text.utils';
import { SemanticIndexService } from '@/integrations/ai/retrieval/semantic-index.service';
import { SemanticSearchMode, SemanticSyncResult } from '@/integrations/ai/interfaces/semantic-index.interface';
import { AiCallTrack } from '@/integrations/ai/interfaces/ai-usage-tracking.interface';
import { KnowledgeSearchInput } from './dto/knowledge.dto';

const ARTICLE = WikiAiSourceType.KNOWLEDGE_ARTICLE;
const ARTICLE_SELECT = { id: true, title: true, slug: true, summary: true, visibility: true, project_id: true, locale: true } satisfies Prisma.KnowledgeArticleSelect;

/**
 * 13 §3, §6 — semantic retrieval (RAG) over help-center articles, on the shared AI knowledge index (SemanticIndexService).
 * Only PUBLISHED, non-archived, non-trashed articles are indexed: title, summary, keywords and body, chunked by heading and
 * embedded with the organization's OpenAI connection. Articles are re-indexed on every `support.knowledge_article.*`
 * event and backfilled by the background sweep. The support AI (suggested replies, AI agent) and the knowledge search
 * endpoint / MCP tool retrieve through `search`, which filters by visibility and project before ranking.
 */
@Injectable()
export class KnowledgeIndexService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(KnowledgeIndexService.name);
    private readonly listener = (event: PublishedEvent) => this.onEvent(event);

    constructor(
        private readonly prisma: PrismaService,
        private readonly events: EventsService,
        private readonly index: SemanticIndexService,
    ) { }

    onModuleInit() {
        this.events.bus.on('event', this.listener);
        this.index.register({
            source_type: ARTICLE,
            staleSourceIds: async (organizationId, model, limit) => {
                const rows = await this.prisma.knowledgeArticle.findMany({
                    where: {
                        organization_id: organizationId, status: 'PUBLISHED', archived_at: null, deleted_at: null,
                        OR: [
                            { ai_index_entries: { none: { source_type: ARTICLE } } },
                            ...(model ? [{ ai_index_entries: { some: { source_type: ARTICLE, OR: [{ embedding_model: null }, { embedding_model: { not: model } }] } } }] : []),
                        ],
                    },
                    select: { id: true },
                    orderBy: { updated_at: 'desc' },
                    take: limit,
                });
                return rows.map((r) => r.id);
            },
            orphanWhere: () => ({ OR: [{ knowledge_article_id: null }, { knowledge_article: { OR: [{ status: { not: 'PUBLISHED' } }, { archived_at: { not: null } }, { deleted_at: { not: null } }] } }] }),
            indexSource: (organizationId, id) => this.indexArticle(organizationId, id),
        });
    }

    onModuleDestroy() {
        this.events.bus.off('event', this.listener);
    }

    /** Created, updated, published, unpublished, archived, trashed, restored… — indexArticle decides whether it stays indexed. */
    private onEvent(event: PublishedEvent) {
        if (!event.organization_id || !event.entity_id || !event.event_key.startsWith('support.knowledge_article.')) return;
        const orgId = event.organization_id;
        const id = event.entity_id;
        setImmediate(() => void this.indexArticle(orgId, id).catch((e) => this.logger.warn(`index article ${id} failed: ${(e as Error).message}`)));
    }

    async indexArticle(organizationId: string, id: string): Promise<SemanticSyncResult> {
        const a = await this.prisma.knowledgeArticle.findFirst({
            where: { id, organization_id: organizationId, deleted_at: undefined },
            select: { id: true, title: true, summary: true, body: true, keywords: true, status: true, visibility: true, archived_at: true, deleted_at: true, current_version: true },
        });
        if (!a || a.status !== 'PUBLISHED' || a.archived_at || a.deleted_at) {
            await this.index.removeSource(ARTICLE, id);
            return { chunks: 0, embedded: 0, error: null };
        }
        const markdown = [a.summary?.trim(), a.keywords.length ? `Keywords: ${a.keywords.join(', ')}` : null, richTextToMarkdown(a.body)].filter(Boolean).join('\n\n');
        return this.index.syncSource({
            organization_id: organizationId,
            source_type: ARTICLE,
            source_id: id,
            title: a.title,
            markdown,
            link: { knowledge_article_id: id },
            customer_visible: a.visibility !== KnowledgeVisibility.INTERNAL,
            source_version: a.current_version,
            track: { feature: 'support.knowledge_index', record: { type: 'knowledge_article', id } },
        });
    }

    /**
     * Published articles ranked by meaning (best passage per article). `projectId`: general articles plus those of that
     * project, never another project's. `visibilities` limits who the article is for (the customer-facing agent passes
     * PUBLIC). Falls back to keyword matching without an OpenAI connection; `mode` says which ran.
     */
    async search(organizationId: string, input: { q: string; projectId: string | null; visibilities?: KnowledgeVisibility[]; mode?: SemanticSearchMode; limit?: number; min_score?: number; track: AiCallTrack }) {
        const limit = input.limit ?? 5;
        const article: Prisma.KnowledgeArticleWhereInput = {
            organization_id: organizationId,
            status: 'PUBLISHED',
            archived_at: null,
            deleted_at: null,
            ...(input.visibilities?.length && { visibility: { in: input.visibilities } }),
            OR: input.projectId ? [{ project_id: null }, { project_id: input.projectId }] : [{ project_id: null }],
        };
        const res = await this.index.retrieve({
            organization_id: organizationId,
            source_type: ARTICLE,
            query: input.q,
            where: { knowledge_article: article },
            mode: input.mode,
            limit: limit * 4,
            min_score: input.min_score ?? 0.25,
            track: input.track,
        });
        const passages = new Map<string, { score: number; texts: string[] }>();
        for (const h of res.hits) {
            const p = passages.get(h.source_id) ?? { score: h.score, texts: [] };
            p.texts.push(h.content_text.split('\n').slice(1).join('\n'));
            passages.set(h.source_id, p);
        }
        const ids = [...passages.keys()].slice(0, limit);
        const rows = ids.length ? await this.prisma.knowledgeArticle.findMany({ where: { ...article, id: { in: ids } }, select: ARTICLE_SELECT }) : [];
        const articles = ids.flatMap((id) => {
            const r = rows.find((x) => x.id === id);
            const p = passages.get(id)!;
            return r ? [{ ...r, score: p.score, excerpt: p.texts[0].replace(/\s+/g, ' ').slice(0, 280), passages: p.texts }] : [];
        });
        return { mode: res.mode, fallback_reason: res.fallback_reason, articles };
    }

    /** GET /support/knowledge/search and the support_knowledge_search MCP tool (staff: every visibility unless filtered). */
    async searchForStaff(ctx: OrgContext, input: KnowledgeSearchInput) {
        const res = await this.search(ctx.organization_id, {
            q: input.q,
            projectId: input.project_id && input.project_id !== 'none' ? input.project_id : null,
            visibilities: input.visibility,
            mode: input.mode,
            limit: input.limit,
            track: { feature: 'support.knowledge_search', ctx },
        });
        return { mode: res.mode, fallback_reason: res.fallback_reason, items: res.articles.map(({ passages: _p, ...a }) => a) };
    }
}
