import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, RecordEntityType } from 'generated/prisma';
import { TrashRegistry } from '@/shared/trash/trash.registry';
import { DocsAccessService } from './docs-access.service';
import { DocsPagesService } from './services/pages.service';
import { DocsSpacesService } from './services/spaces.service';
import { DocsFormsService } from './services/forms.service';
import { DocsPollsService } from './services/polls.service';

/**
 * Docs pages and spaces in the Docs trash (shared/trash). Docs moves them to the trash itself (a page takes its
 * sub-pages, a space its pages) and restores them itself; the shared trash lists them, runs "Delete forever"
 * (`docs.trash.manage`) and the daily clean-up after the Docs trash period. The Docs trash page (/docs/trash) stays
 * the app's own view (with the Archived tab).
 *
 * Forms and polls go to the same trash through the shared service: a form keeps its responses (and its slug) and a
 * poll its votes until "Delete forever" or the daily clean-up.
 */
@Injectable()
export class DocsTrash implements OnModuleInit {
    constructor(
        private readonly registry: TrashRegistry,
        private readonly access: DocsAccessService,
        private readonly pages: DocsPagesService,
        private readonly spaces: DocsSpacesService,
        private readonly forms: DocsFormsService,
        private readonly polls: DocsPollsService,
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
            {
                type: 'custom_form', module: M, entity_type: RecordEntityType.CUSTOM_FORM, event_prefix: 'docs.form', label: 'Form', plural: 'Forms',
                permissions: ['docs.forms.delete'],
                delegate: (db) => db.customForm,
                select: { name: true, kind: true, space: { select: { name: true } }, _count: { select: { submissions: true } } },
                display: (r) => ({ title: r.name, subtitle: [r.space?.name, `${r._count?.submissions ?? 0} responses`].filter(Boolean).join(' · ') }),
                search: ['name'],
                purge: (_ctx, row, db) => this.forms.purgeTrashed(db, row.id),
                route: (id) => `/docs/forms/${id}`,
            },
            {
                type: 'wiki_poll', module: M, entity_type: RecordEntityType.WIKI_POLL, event_prefix: 'docs.poll', label: 'Poll', plural: 'Polls',
                // Like PollsService.remove: docs.polls.delete for anyone's poll, the owner with docs.polls.create for their own.
                permissions: ['docs.polls.delete', 'docs.polls.create'],
                delegate: (db) => db.wikiPoll,
                select: { question: true, space: { select: { name: true } } },
                display: (r) => ({ title: r.question, subtitle: r.space?.name ?? null }),
                search: ['question'],
                scope: (ctx) => this.polls.trashScope(ctx),
                purge: async (_ctx, row, db) => { await db.wikiPoll.delete({ where: { id: row.id } }); },
                route: (id) => `/docs/polls/${id}`,
            },
        ]);
    }
}
