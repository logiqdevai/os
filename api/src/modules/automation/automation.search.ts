import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { SearchRegistry } from '@/shared/search/search.registry';
import { RulesService } from './rules/rules.service';

/** Automation workflows in the global search (shared/search): name and description, in the caller's automation scope. */
@Injectable()
export class AutomationSearch implements OnModuleInit {
    constructor(
        private readonly registry: SearchRegistry,
        private readonly rules: RulesService,
    ) { }

    onModuleInit() {
        this.registry.register({
            type: 'automation_rule', module: ModuleKey.AUTOMATION, label: 'Workflow', plural: 'Workflows', permissions: ['automation.rules.read'],
            delegate: (db) => db.automationRule,
            where: { deleted_at: null },
            fields: ['name', 'description'],
            select: { name: true, description: true, status: true, enabled: true },
            display: (r) => ({ title: r.name, subtitle: r.enabled ? 'On' : 'Off' }),
            snippet_fields: ['description'],
            scope: (ctx) => this.rules.scopeWhere(ctx, 'automation.rules.read') as Record<string, unknown>,
            route: (r) => `/automation/workflows/${r.id}`,
        });
    }
}
