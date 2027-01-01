import { Injectable } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { TRASH_APP_BY_MODULE } from './trash.constants';
import { TrashableType } from './interfaces/trash.interface';

/** Registry of trashable record types, keyed by `type`. */
@Injectable()
export class TrashRegistry {
    private readonly types = new Map<string, TrashableType>();

    register(t: TrashableType) {
        if (this.types.has(t.type)) throw new Error(`Trash type ${t.type} registered twice`);
        const app = TRASH_APP_BY_MODULE.get(t.module);
        if (!app) throw new Error(`Trash type ${t.type}: module ${t.module} has no trash (TRASH_APPS)`);
        const unknown = t.permissions.filter((k) => !app.delete_permissions.includes(k));
        if (unknown.length) throw new Error(`Trash type ${t.type}: add ${unknown.join(', ')} to TRASH_APPS[${t.module}].delete_permissions`);
        this.types.set(t.type, t);
    }

    registerMany(types: TrashableType[]) {
        types.forEach((t) => this.register(t));
    }

    get(type: string): TrashableType | undefined {
        return this.types.get(type);
    }

    all(): TrashableType[] {
        return [...this.types.values()];
    }

    forModule(module: ModuleKey): TrashableType[] {
        return this.all().filter((t) => t.module === module);
    }
}
