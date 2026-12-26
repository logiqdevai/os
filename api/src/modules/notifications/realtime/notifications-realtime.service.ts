import { Injectable } from '@nestjs/common';
import { RealtimeService } from '@/core/realtime/realtime.service';

/**
 * 14 — inbox change signal over the shared realtime layer (core/realtime, SSE). The server sends
 * `notifications.changed {reason}` to a member's open tabs when notifications are created for them or when they change
 * read / archive state elsewhere. The app then refetches its counts and open inbox, so the inbox stays live without
 * polling. Nothing private travels in the event: clients re-read through the REST API, which applies the permission checks.
 */
@Injectable()
export class NotificationsRealtime {
    constructor(private readonly realtime: RealtimeService) { }

    /** Tell these members' open apps that their inbox changed. Fire-and-forget; never throws. */
    changed(membershipIds: (string | null | undefined)[], reason: 'created' | 'updated') {
        this.realtime.toMembers(membershipIds, 'notifications.changed', { reason });
    }
}
