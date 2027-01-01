import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { RetentionService } from './retention.service';
import { DataClassParamSchema, LegalHoldSchema, UpdateRetentionPolicySchema } from './dto/retention.dto';

@Injectable()
export class RetentionMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly retention: RetentionService,
    ) { }

    onModuleInit() {
        const base = { permission: 'organizations.retention.manage', module: ModuleKey.ADMINISTRATION, resource_type: 'organization_retention_policy' } as const;
        this.registry.registerMany([
            { ...base, name: 'organizations_retention_list', description: 'Retention policies of platform data (audit events, sessions, invitations, webhook deliveries) with the rows eligible now.', input: z.object({}), handler: (ctx) => this.retention.findAll(ctx) },
            {
                ...base,
                name: 'organizations_retention_update',
                description: 'Change the retention period, action or legal hold of one data class. Needs human confirmation.',
                sensitive: true,
                input: UpdateRetentionPolicySchema.extend({ data_class: DataClassParamSchema }),
                handler: (ctx, { data_class, ...dto }) => this.retention.update(ctx, data_class, dto),
            },
            {
                ...base,
                name: 'organizations_retention_legal_hold_set',
                description: 'Turn the organization-wide legal hold on or off for every data class (while on, retention deletes nothing). A reason is required to turn it on.',
                sensitive: true,
                input: LegalHoldSchema,
                handler: (ctx, a) => this.retention.setLegalHold(ctx, a.enabled, a.reason),
            },
            {
                ...base,
                name: 'organizations_retention_run',
                description: 'Apply the saved retention policies now instead of waiting for the daily run. Deleted records cannot be restored. Returns what was deleted or anonymized per data class.',
                sensitive: true,
                input: z.object({}),
                handler: (ctx) => this.retention.runNow(ctx),
            },
        ]);
    }
}
