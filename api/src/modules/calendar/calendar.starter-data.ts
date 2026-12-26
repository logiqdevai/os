import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { StarterDataRegistry } from '@/shared/starter-data/starter-data.registry';
import { CalendarAccessService } from './calendar-access.service';

/** Module 19 starter data: calendar event types. */
@Injectable()
export class CalendarStarterData implements OnModuleInit {
    constructor(
        private readonly registry: StarterDataRegistry,
        private readonly access: CalendarAccessService,
    ) { }

    onModuleInit() {
        this.registry.registerMany([
            {
                key: 'calendar.event_types',
                module: ModuleKey.CALENDAR,
                description: 'Calendar event types',
                seed: async ({ organization_id }) => { await this.access.ensureEventTypes(organization_id); },
            },
        ]);
    }
}
