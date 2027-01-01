import { Injectable } from '@nestjs/common';
import { SearchableType } from './interfaces/search.interface';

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
