import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { SearchRegistry } from '@/shared/search/search.registry';
import { GlobalSearchQuerySchema } from '@/shared/search/dto/global-search.schema';
import { GlobalSearchService } from '@/shared/search/search.service';

/**
 * MCP tool for the global search: same service, permission and scope checks as GET /search. Registered after every
 * module has registered its search types, so the tool opens for any of their read keys.
 */
@Injectable()
export class SearchMcp implements OnApplicationBootstrap {
    constructor(
        private readonly mcp: McpRegistry,
        private readonly registry: SearchRegistry,
        private readonly search: GlobalSearchService,
    ) { }

    onApplicationBootstrap() {
        const keys = this.registry.permissions();
        this.mcp.register({
            name: 'platform_search_find',
            description:
                'Search records across every app the caller can open (projects, tasks, CRM, support tickets and conversations, chat messages, proposals, contracts, invoices, docs, files, people, calendar and more) by free text in titles, names, descriptions and message text, by reference (WEB-12, TCK-104, INV-2026-001) or by record id. Results are grouped per app with the record type, id and app route. Narrow with modules (ModuleKey values) or types. Use it to find the id of a record the user names, then call that app\'s tools.',
            permission: keys[0] ?? 'tasks.tasks.read',
            any_permissions: keys,
            module: ModuleKey.ADMINISTRATION,
            resource_type: 'search',
            read_only: true,
            input: GlobalSearchQuerySchema,
            handler: (ctx, a) => this.search.search(ctx, a),
        });
    }
}
