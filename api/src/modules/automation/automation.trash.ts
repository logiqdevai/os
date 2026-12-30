import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, RecordEntityType } from 'generated/prisma';
import { TrashRegistry } from '@/shared/trash/trash.registry';
import { RulesService } from './rules/rules.service';

/**
 * Workflows in the Automation trash (shared/trash). Deleting a workflow moves it to the trash and pauses it
 * (RulesService.remove); restoring re-arms its schedule (`custom.restore`); the daily clean-up (or "Delete forever")
 * removes it with its versions, runs and schedule.
 */
@Injectable()
export class AutomationTrash implements OnModuleInit {
    constructor(
        private readonly registry: TrashRegistry,
        private readonly rules: RulesService,
    ) { }

    onModuleInit() {
        this.registry.register({
            type: 'automation_rule', module: ModuleKey.AUTOMATION, entity_type: RecordEntityType.AUTOMATION_RULE, event_prefix: 'automation.rule', label: 'Workflow', plural: 'Workflows',
            permissions: ['automation.rules.delete'],
            delegate: (db) => db.automationRule,
            select: { name: true, trigger_key: true, status: true },
            display: (r) => ({ title: r.name, subtitle: [r.trigger_key, r.status ? String(r.status).toLowerCase() : null].filter(Boolean).join(' · ') || null }),
            search: ['name', 'description', 'trigger_key'],
            scope: (ctx) => this.rules.scopeWhere(ctx, 'automation.rules.delete'),
            route: (id) => `/automation/workflows/${id}`,
            custom: { restore: (ctx, id) => this.rules.restoreFromTrash(ctx, id) },
            purge: (_ctx, row, db) => this.rules.purgeTrashed(row.id, db),
        });
    }
}
