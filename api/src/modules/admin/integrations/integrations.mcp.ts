import { Injectable, OnModuleInit } from '@nestjs/common';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { IntegrationsService } from './integrations.service';
import { ModuleKey } from 'generated/prisma';
import { IntegrationQuerySchema, UpdateIntegrationSchema, UpdateUsageLimitsSchema } from './dto/integration.dto';

const READ = 'organizations.integrations.read';
const MANAGE = 'organizations.integrations.manage';

/**
 * Agents may read connections and change non-secret settings. Connecting a provider and replacing its secret values
 * stay human steps in the UI / REST (credentials are entered by people, never by agents).
 */
@Injectable()
export class IntegrationsMcp implements OnModuleInit {
    constructor(private readonly registry: McpRegistry, private readonly integrations: IntegrationsService) { }

    onModuleInit() {
        const base = { module: ModuleKey.ADMINISTRATION, resource_type: 'integration_connection' } as const;
        const id = z.object({ id: z.string().uuid().describe('ID of the integration connection.') });
        this.registry.registerMany([
            {
                ...base,
                name: 'organizations_integrations_list',
                description: 'List connected integrations with status and key hints (never secrets).',
                permission: READ,
                input: IntegrationQuerySchema,
                handler: (ctx, a) => this.integrations.findAll(ctx, a),
            },
            {
                ...base,
                name: 'organizations_integrations_providers_list',
                description: 'List the providers that can be connected (category, secret and config field keys, test mode, default support, usage limit keys).',
                permission: READ,
                input: z.object({}),
                handler: async () => this.integrations.providers(),
            },
            {
                ...base,
                name: 'organizations_integrations_get',
                description: 'Get one integration connection (never secrets) with daily usage for the last 30 days and month-to-date totals.',
                permission: READ,
                input: id,
                handler: (ctx, a) => this.integrations.findOne(ctx, a.id),
            },
            {
                ...base,
                name: 'organizations_integrations_update',
                description: 'Change the name, non-secret config (merged into the stored config) or branch restriction (null = whole organization) of a connection. Secret values are changed by a person in the app.',
                permission: MANAGE,
                sensitive: true,
                input: UpdateIntegrationSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, { id: connectionId, ...dto }) => this.integrations.update(ctx, connectionId, dto),
            },
            {
                ...base,
                name: 'organizations_integrations_usage_limits_set',
                description: 'Replace the usage limits of a connection (e.g. monthly_spend_limit_usd for AI providers). Keys come from the provider\'s usageLimits; null or a missing key removes a limit.',
                permission: MANAGE,
                sensitive: true,
                input: UpdateUsageLimitsSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, { id: connectionId, ...dto }) => this.integrations.setUsageLimits(ctx, connectionId, dto),
            },
            {
                ...base,
                name: 'organizations_integrations_verify',
                description: 'Test the stored credentials against the provider and update the connection status. Returns the connection and the verification result.',
                permission: MANAGE,
                input: id,
                handler: (ctx, a) => this.integrations.verify(ctx, a.id),
            },
            {
                ...base,
                name: 'organizations_integrations_default_set',
                description: 'Make a connection the default of its category and mode (e.g. the AI provider or email sender modules use). The previous default is unset.',
                permission: MANAGE,
                sensitive: true,
                input: id,
                handler: (ctx, a) => this.integrations.setDefault(ctx, a.id),
            },
            {
                ...base,
                name: 'organizations_integrations_enable',
                description: 'Re-enable a disabled connection. It does not become the default again automatically.',
                permission: MANAGE,
                sensitive: true,
                input: id,
                handler: (ctx, a) => this.integrations.setEnabled(ctx, a.id, true),
            },
            {
                ...base,
                name: 'organizations_integrations_disable',
                description: 'Disable a connection without deleting its credentials; it stops being the default. Enable it again with organizations_integrations_enable.',
                permission: MANAGE,
                sensitive: true,
                input: id,
                handler: (ctx, a) => this.integrations.setEnabled(ctx, a.id, false),
            },
            {
                ...base,
                name: 'organizations_integrations_disconnect',
                description: 'Disconnect a provider: its stored secret is destroyed permanently and the webhook URL stops working. A person must connect it again to use it.',
                permission: MANAGE,
                sensitive: true,
                input: id,
                handler: (ctx, a) => this.integrations.disconnect(ctx, a.id),
            },
        ]);
    }
}
