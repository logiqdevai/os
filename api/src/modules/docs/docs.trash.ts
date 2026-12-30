import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, RecordEntityType } from 'generated/prisma';
import { TrashRegistry } from '@/shared/trash/trash.registry';
import { DocsAccessService } from './docs-access.service';
import { DocsPagesService } from './services/pages.service';
import { DocsSpacesService } from './services/spaces.service';

/**
 * Docs pages and spaces in the Docs trash (shared/trash). Docs moves them to the trash itself (a page takes its
 * sub-pages, a space its pages) and restores them itself; the shared trash lists them, runs "Delete forever"
 * (`docs.trash.manage`) and the daily clean-up after the Docs trash period. The Docs trash page (/docs/trash) stays
 * the app's own view (with the Archived tab).
 */
@Injectable()
export class DocsTrash implements OnModuleInit {
    constructor(
        private readonly registry: TrashRegistry,
        private readonly access: DocsAccessService,
        private readonly pages: DocsPagesService,
        private readonly spaces: DocsSpacesService,
    ) { }

    onModuleInit() {
        const M = ModuleKey.BUSINESS_DOCS;
        this.registry.registerMany([
            {
                type: 'wiki_page', module: M, entity_type: RecordEntityType.WIKI_PAGE, event_prefix: 'docs.page', label: 'Page', plural: 'Pages',
                permissions: ['docs.pages.delete', 'docs.pages.archive'],
                delegate: (db) => db.wikiPage,
                select: { title: true, space: { select: { name: true } } },
                display: (r) => ({ title: r.title, subtitle: r.space?.name ?? null }),
                search: ['title'],
                // Pages the caller can read (space access, private spaces, page grants); pages of a trashed space come back with the space.
                scope: async (ctx) => this.access.readablePageWhere(ctx, await this.access.principals(ctx), { includeDeleted: true }),
                custom: { restore: (ctx, id) => this.pages.restore(ctx, id) },
                purge: (_ctx, row, db) => this.pages.purgeTrashed(db, { id: row.id, organization_id: row.organization_id }),
                route: (id) => `/docs/pages/${id}`,
            },
            {
                type: 'wiki_space', module: M, entity_type: RecordEntityType.WIKI_SPACE, event_prefix: 'docs.space', label: 'Space', plural: 'Spaces',
                permissions: ['docs.spaces.manage'],
                delegate: (db) => db.wikiSpace,
                select: { name: true, description: true },
                display: (r) => ({ title: r.name, subtitle: r.description }),
                search: ['name'],
                scope: async (ctx) => this.access.readableSpaceWhere(ctx, await this.access.principals(ctx), { includeDeleted: true }),
                custom: { restore: (ctx, id) => this.spaces.restore(ctx, id) },
                purge: (_ctx, row, db) => this.spaces.purgeTrashed(db, { id: row.id, organization_id: row.organization_id }),
                route: (id) => `/docs/spaces/${id}`,
            },
        ]);
    }
}
