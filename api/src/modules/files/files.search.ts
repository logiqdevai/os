import { Injectable, OnModuleInit } from '@nestjs/common';
import { DocumentStatus, ModuleKey } from 'generated/prisma';
import { SearchRegistry } from '@/shared/search/search.registry';
import { DocumentsService } from './services/documents.service';

/** Files in the global search (shared/search): title, file name and description, in the caller's document scope. */
@Injectable()
export class FilesSearch implements OnModuleInit {
    constructor(
        private readonly registry: SearchRegistry,
        private readonly documents: DocumentsService,
    ) { }

    onModuleInit() {
        this.registry.register({
            type: 'document', module: ModuleKey.DOCUMENTS, label: 'File', plural: 'Files', permissions: ['documents.documents.read'],
            delegate: (db) => db.document,
            where: { deleted_at: null, status: { not: DocumentStatus.DELETED } },
            fields: ['title', 'filename', 'description'],
            select: { title: true, filename: true, description: true, mimetype: true, project: { select: { name: true } }, company: { select: { name: true } } },
            display: (r) => ({ title: r.title || r.filename, subtitle: [r.title && r.filename !== r.title ? r.filename : null, r.project?.name ?? r.company?.name].filter(Boolean).join(' · ') || null }),
            snippet_fields: ['description'],
            scope: (ctx) => this.documents.scopeWhere(ctx, 'documents.documents.read') as Record<string, unknown>,
            route: (r) => `/files/documents/${r.id}`,
        });
    }
}
