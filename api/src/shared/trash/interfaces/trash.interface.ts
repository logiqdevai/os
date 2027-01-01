import { ModuleKey, Prisma, RecordEntityType } from 'generated/prisma';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';

/** One app that has a trash: its label, the key that manages its trash, and the keys that may move records into it. */
export interface TrashApp {
    module: ModuleKey;
    /** Shown in the Trash page and Admin → Data retention. */
    label: string;
    /** Prefix of the app's MCP trash tools (`<prefix>_trash_list` …). */
    mcp_prefix: string;
    /** Delete permanently, empty the trash, and set this app's trash period. Also sees every type in the app's trash. */
    manage_permission: string;
    /**
     * `*.delete` keys of the record types that go to this app's trash. Holding one lets a member see and restore
     * that type's trashed records. Every registered type's permission must be listed here.
     */
    delete_permissions: string[];
}

/** A Prisma client or interactive transaction. */
export type TrashDb = Prisma.TransactionClient;

/** A trashed row as the trash reads it: at least `id`, `deleted_at` and the type's display columns (`organization_id` unless the type sets `org_where`). */
export type TrashRow = { id: string; deleted_at: Date | null; [key: string]: any };

/**
 * One kind of record that goes to an app's trash. Feature modules register theirs in `onModuleInit` (a
 * `<feature>.trash.ts` provider), like MCP tools and activity-undo handlers. The trash service owns everything else:
 * listing, restore, permanent delete, the daily purge, audit, events, MCP tools and undo.
 */
export interface TrashableType {
    /** Stable id in URLs, MCP arguments and audit `resource_type`, e.g. `crm_contact`. */
    type: string;
    module: ModuleKey;
    /** Links events and the activity feed; also removes tags, custom field values and record links on purge. */
    entity_type?: RecordEntityType;
    /** Event key prefix: `<prefix>.trashed`, `<prefix>.restored_from_trash`, `<prefix>.deleted`. */
    event_prefix: string;
    label: string;
    plural: string;
    /**
     * Keys that may move this type to the trash and restore it (any one). Each must be in the app's
     * `TRASH_APPS.delete_permissions`. The app's `manage_permission` always works too.
     */
    permissions: string[];
    /** The Prisma delegate of the model (`(db) => db.crmContact`). */
    delegate: (db: TrashDb) => any;
    /**
     * How a row belongs to an organization, for models without their own `organization_id` (a project's risks reach it
     * through the project: `(org) => ({ project: { organization_id: org } })`). Default `{ organization_id }`.
     */
    org_where?: (organizationId: string) => Record<string, unknown>;
    /** Column that stores who trashed the record. Default `deleted_by_membership_id`. */
    deleted_by_field?: 'deleted_by_membership_id' | 'deleted_by_user_id';
    /** Columns the trash needs to show a row (id and deleted_at are added). */
    select: Record<string, unknown>;
    /** Title and secondary line in the Trash page. */
    display: (row: TrashRow) => { title: string; subtitle?: string | null };
    /** String columns searched by the Trash page's search box. */
    search?: string[];
    /**
     * Extra filter on every trash read of this type for this caller (scope: owner, branch, project access …). Return
     * null when the caller may see none of them. Members with the app's manage key skip it.
     */
    scope?: (ctx: OrgContext) => Promise<Record<string, unknown> | null> | Record<string, unknown> | null;
    /** Throw (409 / 403) when this record may not go to the trash, e.g. an issued invoice or a signed contract. */
    assertTrashable?: (ctx: OrgContext, row: TrashRow) => Promise<void> | void;
    /** Throw when the record cannot come back now, e.g. its parent is still in the trash. */
    assertRestorable?: (ctx: OrgContext, row: TrashRow) => Promise<void> | void;
    /** Extra columns written when trashing / restoring (a status, a cleared position …). */
    trash_data?: Record<string, unknown>;
    restore_data?: Record<string, unknown>;
    /**
     * The module moves records to the trash and restores them itself (Docs subtrees, Files, Boards), with its own
     * audit and events. The trash service calls these instead of writing the columns.
     */
    custom?: {
        restore: (ctx: OrgContext, id: string) => Promise<unknown>;
    };
    /**
     * Delete the record for good: the module's own cleanup and the row. Runs in a transaction unless
     * `own_transaction` (file bytes in storage). Tags, custom field values and record links go afterwards.
     */
    purge: (ctx: OrgContext, row: TrashRow, db: TrashDb) => Promise<void>;
    own_transaction?: boolean;
    /** The module writes its own purge audit event and event (Docs, Files, Boards). */
    self_audited?: boolean;
    /** Manual permanent delete goes through the app instead (Files: two-person approval). The daily purge still runs. */
    manual_purge_blocked?: string;
    /** Route of the record in the app, for links from the activity feed (`/crm/contacts/:id`). */
    route?: (id: string) => string;
}

export interface TrashItem {
    type: string;
    label: string;
    id: string;
    title: string;
    subtitle: string | null;
    deleted_at: Date;
    deleted_by: { id: string; name: string } | null;
    /** When the daily job deletes it for good; null = kept until someone empties the trash. */
    purge_at: Date | null;
    route: string | null;
}
