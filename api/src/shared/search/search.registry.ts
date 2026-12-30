import { Injectable } from '@nestjs/common';
import { ModuleKey, Prisma } from 'generated/prisma';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';

/** A Prisma client or interactive transaction. */
export type SearchDb = Prisma.TransactionClient;

/** A matched row as the search reads it: `id` plus the type's selected columns. */
export type SearchRow = { id: string; [key: string]: any };

/**
 * One kind of record the global search (app bar) finds. Feature modules register theirs in `onModuleInit` (a
 * `<feature>.search.ts` provider), like trash types and MCP tools. The search service owns the rest: the query text,
 * id and reference matching, permission and scope filtering, enabled modules, ranking, snippets and grouping per app.
 */
export interface SearchableType {
    /** Stable id, e.g. `crm_company`; used in the `types` filter of the endpoint and the MCP tool. */
    type: string;
    module: ModuleKey;
    label: string;
    plural: string;
    /** Read keys that let the caller find this type (any one). The `scope` filter narrows the rows further. */
    permissions: string[];
    /** The Prisma delegate of the model (`(db) => db.crmCompany`). */
    delegate: (db: SearchDb) => any;
    /** How a row belongs to an organization, for models without their own `organization_id`. Default `{ organization_id }`. */
    org_where?: (organizationId: string) => Record<string, unknown>;
    /** Always-on filter: not trashed, not a template, not a system row … (e.g. `{ deleted_at: null }`). */
    where?: Record<string, unknown>;
    /** String columns matched with "contains, case-insensitive" (titles, names, descriptions, message text, numbers). */
    fields: string[];
    /** Extra match conditions for this text, e.g. a task identifier `WEB-12` or a ticket reference. Return [] when none apply. */
    match?: (q: string) => Record<string, unknown>[];
    /** The text is this row's reference (identifier, number): the result is ranked first. */
    is_exact?: (row: SearchRow, q: string) => boolean;
    /** Columns the result needs (id is added). Include the `snippet_fields`. A function gets the text (e.g. to read the matching message). */
    select: Record<string, unknown> | ((q: string) => Record<string, unknown>);
    /** Title and secondary line of a result. */
    display: (row: SearchRow) => { title: string; subtitle?: string | null };
    /** Long text columns (description, body): the result shows an excerpt around the match when one of them matched. */
    snippet_fields?: string[];
    /** Text to excerpt when it is not a plain column (e.g. the matching message of a conversation). */
    snippet?: (row: SearchRow) => string | null | undefined;
    /** Route of the record in the app (`/crm/companies/:id`). */
    route: (row: SearchRow) => string;
    /**
     * Extra filter for this caller (owner, branch, project access, channel membership …). Return null when the caller
     * may see none of them.
     */
    scope?: (ctx: OrgContext) => Promise<Record<string, unknown> | null> | Record<string, unknown> | null;
    /** Newest first by default (`updated_at`); set for models without it. */
    order_by?: Record<string, unknown> | Record<string, unknown>[];
    /** Weight when results are ranked inside one app (higher first). Primary records (project, task) > content inside them. */
    weight?: number;
}

/** Registry of searchable record types, keyed by `type`. */
@Injectable()
export class SearchRegistry {
    private readonly types = new Map<string, SearchableType>();

    register(t: SearchableType) {
        if (this.types.has(t.type)) throw new Error(`Search type ${t.type} registered twice`);
        if (!t.permissions.length) throw new Error(`Search type ${t.type} needs at least one read permission`);
        this.types.set(t.type, t);
    }

    registerMany(types: SearchableType[]) {
        types.forEach((t) => this.register(t));
    }

    get(type: string): SearchableType | undefined {
        return this.types.get(type);
    }

    all(): SearchableType[] {
        return [...this.types.values()];
    }

    /** Every read key that finds at least one type (the MCP tool opens for any of them). */
    permissions(): string[] {
        return [...new Set(this.all().flatMap((t) => t.permissions))];
    }
}
