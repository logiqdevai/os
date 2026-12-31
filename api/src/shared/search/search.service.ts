import { Injectable, Logger } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { SearchableType, SearchRegistry, SearchRow } from './search.registry';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SNIPPET_CHARS = 160;

/** App label per module, in the order the groups are shown when they rank the same. */
export const SEARCH_APPS: { module: ModuleKey; label: string }[] = [
    { module: ModuleKey.PROJECTS, label: 'Projects' },
    { module: ModuleKey.TASKS, label: 'Tasks' },
    { module: ModuleKey.CRM, label: 'CRM' },
    { module: ModuleKey.SUPPORT, label: 'Support' },
    { module: ModuleKey.MESSAGING, label: 'Messages' },
    { module: ModuleKey.PROPOSALS, label: 'Proposals' },
    { module: ModuleKey.CONTRACTS, label: 'Contracts' },
    { module: ModuleKey.FINANCE, label: 'Billing' },
    { module: ModuleKey.INCOME_EXPENSE, label: 'Expenses' },
    { module: ModuleKey.BUSINESS_DOCS, label: 'Docs' },
    { module: ModuleKey.DOCUMENTS, label: 'Files' },
    { module: ModuleKey.EMPLOYEES, label: 'People' },
    { module: ModuleKey.CALENDAR, label: 'Calendar' },
    { module: ModuleKey.COMMUNICATION, label: 'Campaigns' },
    { module: ModuleKey.BOARDS, label: 'Boards' },
    { module: ModuleKey.AUTOMATION, label: 'Automation' },
    { module: ModuleKey.TIME_TRACKING, label: 'Time' },
];
const APP_ORDER = new Map(SEARCH_APPS.map((a, i) => [a.module, i]));

export const GlobalSearchQuerySchema = z.object({
    q: z.string().trim().min(2).max(200).describe('Free text: a title, name, description or message text, a reference (WEB-12, TCK-104, INV-2026-001) or a record id'),
    /** Only these apps (ModuleKey values, comma separated in the query string). */
    modules: z.preprocess((v) => (typeof v === 'string' ? v.split(',').filter(Boolean) : v), z.array(z.nativeEnum(ModuleKey)).max(30)).optional().describe('Only search these apps: module keys, comma-separated (such as `CRM,PROJECTS`).'),
    /** Only these record types (e.g. task, crm_deal). */
    types: z.preprocess((v) => (typeof v === 'string' ? v.split(',').filter(Boolean) : v), z.array(z.string().max(60)).max(60)).optional().describe('Only these record types, comma-separated (such as `task,crm_deal`).'),
    /** Results per record type (more when one app or type is chosen). */
    limit: z.coerce.number().int().min(1).max(50).optional().describe('Results per record type (1–50). Default 5, or 20 when `modules` or `types` narrows the search.'),
});
export type GlobalSearchQuery = z.infer<typeof GlobalSearchQuerySchema>;

export interface GlobalSearchItem {
    type: string;
    type_label: string;
    id: string;
    title: string;
    subtitle: string | null;
    snippet: string | null;
    route: string;
    /** The text matched the record id or reference exactly. */
    exact: boolean;
}

export interface GlobalSearchGroup {
    module: ModuleKey;
    label: string;
    items: GlobalSearchItem[];
    /** At least one record type has more matches than shown. */
    has_more: boolean;
}

/** Markdown / HTML to one line of plain text. */
function plain(text: string) {
    return text
        .replace(/<[^>]+>/g, ' ')
        .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/[`*_>#~|]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

/** Excerpt of `text` around the first match of `q` (null when it does not contain it). */
export function excerpt(text: string | null | undefined, q: string): string | null {
    if (!text) return null;
    const flat = plain(String(text));
    const at = flat.toLowerCase().indexOf(q.toLowerCase());
    if (at < 0) return null;
    const start = Math.max(0, at - Math.floor((SNIPPET_CHARS - q.length) / 2));
    const end = Math.min(flat.length, start + SNIPPET_CHARS);
    return `${start > 0 ? '…' : ''}${flat.slice(start, end).trim()}${end < flat.length ? '…' : ''}`;
}

/**
 * Global search (app bar): one text across every app the caller can open. Each module registers its record types
 * (`<feature>.search.ts`); a type is searched only when its module is enabled for the organization and the caller holds
 * one of its read keys, and its rows are narrowed by the type's scope (branch, team, project, owner, channel membership)
 * exactly like the app's own lists. Matches titles, names, descriptions and message text, references and record ids.
 * End-to-end encrypted messages are never searched (12 §56).
 */
@Injectable()
export class GlobalSearchService {
    private readonly logger = new Logger(GlobalSearchService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly registry: SearchRegistry,
    ) { }

    /** Types this caller may search (module enabled, a read key held), optionally narrowed by app or type. */
    private searchable(ctx: OrgContext, query: Pick<GlobalSearchQuery, 'modules' | 'types'>) {
        const enabled = new Set(ctx.effective.modules);
        return this.registry.all().filter((t) =>
            enabled.has(t.module)
            && t.permissions.some((k) => ctx.can(k))
            && (!query.modules?.length || query.modules.includes(t.module))
            && (!query.types?.length || query.types.includes(t.type)));
    }

    async search(ctx: OrgContext, query: GlobalSearchQuery) {
        const q = query.q.trim();
        const types = this.searchable(ctx, query);
        const narrowed = !!(query.modules?.length || query.types?.length);
        const take = query.limit ?? (narrowed ? 20 : 5);
        const isId = UUID.test(q);
        const results = await Promise.all(types.map((t) => this.searchType(ctx, t, q, isId, take)));

        const groups = new Map<ModuleKey, GlobalSearchGroup & { rank: number }>();
        results.forEach((r, i) => {
            if (!r || !r.items.length) return;
            const t = types[i];
            const g = groups.get(t.module) ?? { module: t.module, label: SEARCH_APPS.find((a) => a.module === t.module)?.label ?? t.module, items: [], has_more: false, rank: 0 };
            g.items.push(...r.items.map((item) => ({ ...item, _w: t.weight ?? 0 })) as GlobalSearchItem[]);
            g.has_more ||= r.has_more;
            groups.set(t.module, g);
        });
        const data = [...groups.values()].map((g) => {
            // Exact id / reference first, then titles that start with the text, then by the type's weight.
            const score = (it: GlobalSearchItem & { _w?: number }) => (it.exact ? 100 : 0) + (it.title.toLowerCase().startsWith(q.toLowerCase()) ? 10 : it.title.toLowerCase().includes(q.toLowerCase()) ? 5 : 0) + (it._w ?? 0);
            const items = [...g.items].sort((a, b) => score(b) - score(a)).map(({ _w, ...it }: GlobalSearchItem & { _w?: number }) => it);
            return { module: g.module, label: g.label, items, has_more: g.has_more, rank: Math.max(...items.map(score)) };
        });
        data.sort((a, b) => b.rank - a.rank || (APP_ORDER.get(a.module) ?? 99) - (APP_ORDER.get(b.module) ?? 99));
        return { q, groups: data.map(({ rank: _r, ...g }) => g), total: data.reduce((n, g) => n + g.items.length, 0) };
    }

    private async searchType(ctx: OrgContext, t: SearchableType, q: string, isId: boolean, take: number): Promise<{ items: GlobalSearchItem[]; has_more: boolean } | null> {
        try {
            const scope = t.scope ? await t.scope(ctx) : {};
            if (scope === null) return null;
            const extra = t.match?.(q) ?? [];
            const or = [
                ...t.fields.map((f) => ({ [f]: { contains: q, mode: 'insensitive' } })),
                ...extra,
                ...(isId ? [{ id: q }] : []),
            ];
            const where = {
                AND: [
                    t.org_where ? t.org_where(ctx.organization_id) : { organization_id: ctx.organization_id },
                    t.where ?? {},
                    scope,
                    { OR: or },
                ],
            };
            const rows: SearchRow[] = await t.delegate(this.prisma).findMany({
                where,
                select: { id: true, ...(typeof t.select === 'function' ? t.select(q) : t.select) },
                orderBy: t.order_by ?? { updated_at: 'desc' },
                take: take + 1,
            });
            const items = rows.slice(0, take).map((row) => {
                const d = t.display(row);
                const snippet = [...(t.snippet_fields ?? []).map((f) => row[f]), t.snippet?.(row)].map((text) => excerpt(text, q)).find(Boolean) ?? null;
                const exact = (isId && row.id === q) || !!t.is_exact?.(row, q);
                return { type: t.type, type_label: t.label, id: row.id, title: d.title || t.label, subtitle: d.subtitle ?? null, snippet, route: t.route(row), exact };
            });
            return { items, has_more: rows.length > take };
        } catch (error) {
            // One broken type never breaks the whole search.
            this.logger.warn(`Search type ${t.type} failed: ${(error as Error).message}`);
            return null;
        }
    }

    /** Types the caller can search, grouped by app (for the UI's filter chips and the MCP tool description). */
    scopes(ctx: OrgContext) {
        const types = this.searchable(ctx, {});
        return SEARCH_APPS.filter((a) => types.some((t) => t.module === a.module)).map((a) => ({
            module: a.module,
            label: a.label,
            types: types.filter((t) => t.module === a.module).map((t) => ({ type: t.type, label: t.label, plural: t.plural })),
        }));
    }
}
