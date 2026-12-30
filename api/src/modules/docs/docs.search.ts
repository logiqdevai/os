import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { SearchRegistry } from '@/shared/search/search.registry';
import { DocsAccessService } from './docs-access.service';

/** Docs in the global search (shared/search): pages by title and content, and spaces, limited to what the caller can read (page and space access). */
@Injectable()
export class DocsSearch implements OnModuleInit {
    constructor(
        private readonly registry: SearchRegistry,
        private readonly access: DocsAccessService,
    ) { }

    onModuleInit() {
        const M = ModuleKey.BUSINESS_DOCS;
        this.registry.registerMany([
            {
                type: 'wiki_page', module: M, label: 'Page', plural: 'Pages', permissions: ['docs.pages.read'], weight: 1,
                delegate: (db) => db.wikiPage,
                where: { deleted_at: null },
                fields: ['title', 'excerpt', 'content_markdown'],
                select: { title: true, icon: true, excerpt: true, content_markdown: true, archived_at: true, space: { select: { name: true } } },
                display: (r) => ({ title: `${r.icon ? `${r.icon} ` : ''}${r.title || 'Untitled'}`, subtitle: [r.space?.name, r.archived_at ? 'Archived' : null].filter(Boolean).join(' · ') || null }),
                snippet_fields: ['excerpt', 'content_markdown'],
                scope: async (ctx) => this.access.readablePageWhere(ctx, await this.access.principals(ctx)) as Record<string, unknown>,
                route: (r) => `/docs/pages/${r.id}`,
            },
            {
                type: 'wiki_space', module: M, label: 'Space', plural: 'Spaces', permissions: ['docs.pages.read'],
                delegate: (db) => db.wikiSpace,
                where: { deleted_at: null },
                fields: ['name', 'description'],
                select: { name: true, icon: true, description: true },
                display: (r) => ({ title: `${r.icon ? `${r.icon} ` : ''}${r.name}`, subtitle: 'Space' }),
                snippet_fields: ['description'],
                scope: async (ctx) => this.access.readableSpaceWhere(ctx, await this.access.principals(ctx)) as Record<string, unknown>,
                route: (r) => `/docs/spaces/${r.id}`,
            },
        ]);
    }
}
