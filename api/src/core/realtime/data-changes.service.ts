import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client, type Notification } from 'pg';
import { RealtimeBus } from './realtime-bus';
import { RealtimeService } from './realtime.service';
import { DATA_CHANGED_EVENT, DataChangedEvent } from './interfaces/data-changes.interface';

const CHANNEL = 'lq_data_changed';
const TRIGGER = 'lq_realtime_change';
/** Changes of one organization within this window go out as one event. */
const COALESCE_MS = 120;
const MIN_RECONNECT_MS = 1_000;
const MAX_RECONNECT_MS = 30_000;
/** Foreign-key hops a child table may be away from a table with `organization_id` (proposal_sections → proposal_versions → proposals). */
const MAX_HOPS = 3;

/**
 * Tables that never trigger a live refresh: logs and counters written on every request or view (they would refresh
 * every open page all the time), per-user private state, and data that has its own live events (Messaging, notifications,
 * the assistant, board collaboration).
 */
const EXCLUDED = [
    /^_prisma_migrations$/,
    /^(audit_events|platform_events|api_calls|api_key_usage_daily|ai_usage_events|integration_usage_daily|messaging_usage_daily)$/,
    /^(scheduled_job_runs|automation_run_locks|automation_run_waiters|webhook_deliveries|provider_webhook_events|verification_codes|number_sequences)$/,
    /^(wiki_page_views|wiki_page_view_daily|wiki_search_queries|wiki_ai_index_entries|document_recent_accesses|vault_access_logs)$/,
    /^(booking_link_stats_daily|comm_daily_stats|user_appearances|user_sessions|user_devices|password_reset_tokens)$/,
    /^(board_document_updates|board_snapshots|board_search_entries)$/,
    /^(channels|messages|saved_messages)$/, /^channel_/, /^message_/, /^messaging_/,
    /^notifications$/, /^notification_(deliveries|events|digests|push_devices)$/,
    /^assistant_/,
    /^mcp_oauth_/,
];

interface TableRow {
    table: string;
    has_org: boolean;
    current: string | null;
}

interface ForeignKeyRow {
    child: string;
    fk_col: string;
    parent: string;
    parent_col: string;
    parent_type: string;
}

const TABLES_SQL = `
SELECT c.relname AS "table",
       EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'organization_id' AND NOT a.attisdropped) AS has_org,
       (SELECT pg_get_triggerdef(tg.oid) FROM pg_trigger tg WHERE tg.tgrelid = c.oid AND tg.tgname = '${TRIGGER}') AS current
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relispartition`;

/** Single-column foreign keys, NOT NULL ones first (any path to the organization gives the same answer). */
const FOREIGN_KEYS_SQL = `
SELECT ch.relname AS child, ca.attname AS fk_col, p.relname AS parent, pa.attname AS parent_col,
       format_type(pa.atttypid, pa.atttypmod) AS parent_type
FROM pg_constraint con
JOIN pg_class ch ON ch.oid = con.conrelid
JOIN pg_class p ON p.oid = con.confrelid
JOIN pg_namespace n ON n.oid = ch.relnamespace AND n.nspname = 'public'
JOIN pg_attribute ca ON ca.attrelid = con.conrelid AND ca.attnum = con.conkey[1]
JOIN pg_attribute pa ON pa.attrelid = con.confrelid AND pa.attnum = con.confkey[1]
WHERE con.contype = 'f' AND array_length(con.conkey, 1) = 1 AND con.conrelid <> con.confrelid
ORDER BY ch.relname, ca.attnotnull DESC, con.conname`;

/**
 * Trigger arguments that lead from a child table to its organization, or null when there is no such path: the shortest
 * chain of foreign keys to a table with `organization_id`, as `[fk, parent, key, type, fk, parent, key, type…]` (each
 * hop's fk column, in the previous table, before its parent). See migration 20270102123000.
 */
function chainArgs(table: string, orgTables: Set<string>, fks: Map<string, ForeignKeyRow[]>): string[] | null {
    let frontier: { table: string; path: ForeignKeyRow[] }[] = [{ table, path: [] }];
    const seen = new Set([table]);
    for (let hop = 0; hop < MAX_HOPS && frontier.length; hop++) {
        const next: typeof frontier = [];
        for (const node of frontier) {
            for (const fk of fks.get(node.table) ?? []) {
                if (seen.has(fk.parent)) continue;
                const path = [...node.path, fk];
                if (orgTables.has(fk.parent)) return path.flatMap((f) => [f.fk_col, f.parent, f.parent_col, f.parent_type]);
                seen.add(fk.parent);
                next.push({ table: fk.parent, path });
            }
        }
        frontier = next;
    }
    return null;
}

const ident = (name: string) => `"${name.replace(/"/g, '""')}"`;
const literal = (value: string) => `'${value.replace(/'/g, "''")}'`;
/** Trigger arguments as pg_get_triggerdef prints them, without quotes and spaces (to compare). */
const normalizeArgs = (def: string | null) => def?.match(/lq_realtime_notify\((.*)\)\s*$/)?.[1].replace(/['\s]/g, '') ?? null;

/**
 * Live UI updates for every module (no page refresh needed when someone else changes something).
 *
 * Postgres row triggers (`lq_realtime_notify`, migrations 20270102120000 and 20270102123000) send a notification for every
 * committed write to an organization's data, whoever made it: the web app, the REST API, MCP and AI agents, automation,
 * the customer portal, workers. This service LISTENs on one dedicated connection and pushes `data.changed {tables}` to
 * the organization topic of the realtime stream; the app refetches the queries on screen (app/src/hooks/use-live-data.ts),
 * and the customer portal socket forwards it to the organization's portal users (modules/portal/customer/portal-live.gateway.ts).
 * The event carries table names only, never record data: clients reload through REST, which checks permissions.
 *
 * At startup it attaches the trigger to every table that has `organization_id`, and to child tables through their chain
 * of foreign keys to such a table, so new tables are covered without extra work. EXCLUDED lists the tables that must not
 * refresh pages. Several API instances each hear every notification; a Redis key per (transaction, organization, table)
 * makes sure each change is published once.
 */
@Injectable()
export class DataChangesService implements OnApplicationBootstrap, OnModuleDestroy {
    private readonly logger = new Logger(DataChangesService.name);
    private client: Client | null = null;
    private stopped = false;
    private attempt = 0;
    private retryTimer: NodeJS.Timeout | null = null;
    private readonly pending = new Map<string, Set<string>>();
    private flushTimer: NodeJS.Timeout | null = null;

    constructor(
        private readonly config: ConfigService,
        private readonly bus: RealtimeBus,
        private readonly realtime: RealtimeService,
    ) { }

    onApplicationBootstrap() {
        if (!this.config.get<string>('DATABASE_URL')) return;
        void this.connect(true);
    }

    async onModuleDestroy() {
        this.stopped = true;
        if (this.retryTimer) clearTimeout(this.retryTimer);
        if (this.flushTimer) clearTimeout(this.flushTimer);
        const client = this.client;
        this.client = null;
        await client?.end().catch(() => undefined);
    }

    private async connect(sync: boolean) {
        if (this.stopped) return;
        const client = new Client({ connectionString: this.config.get<string>('DATABASE_URL') });
        client.on('error', (e) => this.logger.warn(`data changes listener: ${e.message}`));
        client.on('end', () => {
            if (this.client !== client || this.stopped) return;
            this.client = null;
            this.scheduleReconnect();
        });
        client.on('notification', (n) => this.onNotification(n));
        try {
            await client.connect();
            this.client = client;
            if (sync) await this.syncTriggers(client);
            await client.query(`LISTEN ${CHANNEL}`);
            this.attempt = 0;
        } catch (error) {
            this.logger.warn(`data changes listener could not start: ${(error as Error).message}`);
            this.client = null;
            await client.end().catch(() => undefined);
            this.scheduleReconnect();
        }
    }

    private scheduleReconnect() {
        if (this.stopped || this.retryTimer) return;
        const delay = Math.min(MAX_RECONNECT_MS, MIN_RECONNECT_MS * 2 ** this.attempt++);
        this.retryTimer = setTimeout(() => {
            this.retryTimer = null;
            void this.connect(false);
        }, delay);
    }

    /** Attach the trigger where it is missing or outdated, remove it where it no longer belongs. One instance at a time. */
    private async syncTriggers(client: Client) {
        const fn = await client.query<{ exists: boolean }>(`SELECT to_regproc('lq_realtime_notify') IS NOT NULL AS exists`);
        if (!fn.rows[0]?.exists) {
            this.logger.warn('lq_realtime_notify() is missing (migration 20270102120000_realtime_data_changes not applied): live updates are off');
            return;
        }
        await client.query('BEGIN');
        try {
            await client.query(`SELECT pg_advisory_xact_lock(hashtext('${TRIGGER}'))`);
            const { rows } = await client.query<TableRow>(TABLES_SQL);
            const orgTables = new Set(rows.filter((r) => r.has_org).map((r) => r.table));
            const fks = new Map<string, ForeignKeyRow[]>();
            for (const fk of (await client.query<ForeignKeyRow>(FOREIGN_KEYS_SQL)).rows) fks.set(fk.child, [...(fks.get(fk.child) ?? []), fk]);
            let created = 0;
            let dropped = 0;
            for (const row of rows) {
                const excluded = EXCLUDED.some((re) => re.test(row.table));
                const chain = excluded || row.has_org ? null : chainArgs(row.table, orgTables, fks);
                const args = excluded ? null : row.has_org ? '' : chain ? chain.map(literal).join(', ') : null;
                if (args === null) {
                    if (row.current) {
                        await client.query(`DROP TRIGGER IF EXISTS ${TRIGGER} ON ${ident(row.table)}`);
                        dropped++;
                    }
                    continue;
                }
                if (row.current && normalizeArgs(row.current) === args.replace(/['\s]/g, '')) continue;
                await client.query(`CREATE OR REPLACE TRIGGER ${TRIGGER} AFTER INSERT OR UPDATE OR DELETE ON ${ident(row.table)} FOR EACH ROW EXECUTE FUNCTION lq_realtime_notify(${args})`);
                created++;
            }
            await client.query('COMMIT');
            if (created || dropped) this.logger.log(`live data triggers: ${created} attached or updated, ${dropped} removed`);
        } catch (error) {
            await client.query('ROLLBACK').catch(() => undefined);
            this.logger.warn(`live data triggers not synced: ${(error as Error).message}`);
        }
    }

    private onNotification(n: Notification) {
        if (n.channel !== CHANNEL || !n.payload) return;
        let change: { o?: string; t?: string; x?: string | number };
        try {
            change = JSON.parse(n.payload) as typeof change;
        } catch {
            return;
        }
        const { o: org, t: table, x: tx } = change;
        if (!org || !table) return;
        void this.claim(`${tx}:${org}:${table}`).then((mine) => {
            if (!mine) return;
            let tables = this.pending.get(org);
            if (!tables) { tables = new Set(); this.pending.set(org, tables); }
            tables.add(table);
            this.flushTimer ??= setTimeout(() => this.flush(), COALESCE_MS);
        });
    }

    /** True for the one instance that publishes this change (every instance hears every notification). */
    private async claim(key: string) {
        const redis = this.bus.redis;
        if (!redis) return true;
        const ok = await redis.set(`rt:dc:${key}`, '1', 'PX', 60_000, 'NX').catch(() => 'OK');
        return ok === 'OK';
    }

    private flush() {
        this.flushTimer = null;
        for (const [org, tables] of this.pending) {
            const event: DataChangedEvent = { tables: [...tables].sort() };
            this.realtime.toOrganization(org, DATA_CHANGED_EVENT, event);
        }
        this.pending.clear();
    }
}
