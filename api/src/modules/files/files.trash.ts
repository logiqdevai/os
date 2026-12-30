import { Injectable, OnModuleInit } from '@nestjs/common';
import { DocumentStatus, ModuleKey, RecordEntityType } from 'generated/prisma';
import { TrashRegistry } from '@/shared/trash/trash.registry';
import { DocumentsService } from './services/documents.service';

/**
 * Files in the Files trash (shared/trash, 17 §13). Deleting a file moves it to the trash (status DELETED); it stays
 * restorable for the Files trash period, then the daily clean-up deletes its bytes and record through the same code as
 * an approved deletion request. Deleting permanently by hand still needs a deletion request and a second approver
 * (Files → Trash), so the shared "Delete forever" / "Empty trash" skip files.
 *
 * Folders are not here: a folder can only be deleted when it is empty and has no trash of its own.
 */
@Injectable()
export class FilesTrash implements OnModuleInit {
    constructor(private readonly registry: TrashRegistry, private readonly documents: DocumentsService) { }

    onModuleInit() {
        this.registry.register({
            type: 'document', module: ModuleKey.DOCUMENTS, entity_type: RecordEntityType.DOCUMENT, event_prefix: 'documents.document', label: 'File', plural: 'Files',
            permissions: ['documents.documents.delete', 'documents.documents.restore'],
            delegate: (db) => db.document,
            deleted_by_field: 'deleted_by_user_id',
            select: { title: true, filename: true },
            display: (r) => ({ title: r.title || r.filename, subtitle: r.title && r.title !== r.filename ? r.filename : null }),
            search: ['title', 'filename'],
            scope: (ctx) => this.documents.scopeWhere(ctx, 'documents.documents.delete'),
            assertTrashable: (_ctx, row) => this.documents.assertTrashable(row.id),
            trash_data: { status: DocumentStatus.DELETED },
            custom: { restore: (ctx, id) => this.documents.restore(ctx, id) },
            purge: async (ctx, row) => { await this.documents.purgePermanently(ctx, row.id); },
            own_transaction: true,
            self_audited: true,
            manual_purge_blocked: 'Files are deleted permanently through a deletion request with a second approver (Files → Trash)',
            route: (id) => `/files/documents/${id}`,
        });
    }
}
