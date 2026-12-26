import { Injectable } from '@nestjs/common';
import { OrganizationStarterDataProvider } from './interfaces/starter-data.interface';

/**
 * Registry of organization starter-data providers. Feature modules register theirs in `onModuleInit`
 * (a `<feature>.starter-data.ts` provider), exactly like MCP tools register in `McpRegistry`.
 */
@Injectable()
export class StarterDataRegistry {
    private readonly providers = new Map<string, OrganizationStarterDataProvider>();

    register(provider: OrganizationStarterDataProvider) {
        if (this.providers.has(provider.key)) throw new Error(`Starter data provider ${provider.key} registered twice`);
        this.providers.set(provider.key, provider);
    }

    registerMany(providers: OrganizationStarterDataProvider[]) {
        providers.forEach((p) => this.register(p));
    }

    all(): OrganizationStarterDataProvider[] {
        return [...this.providers.values()];
    }
}
