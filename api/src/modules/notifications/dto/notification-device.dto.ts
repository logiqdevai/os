import { NotificationDigestStatus } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

/**
 * 14 §5 — browser push registration. The app sends the PushSubscription it got from `pushManager.subscribe()` with the
 * deployment's VAPID public key. Only WEB is accepted here: mobile / desktop apps (APNs, FCM) have no provider yet.
 */
export const RegisterPushDeviceSchema = z.object({
    platform: z.literal('WEB').default('WEB').describe('Device platform. Only `WEB` (browser push) is supported.'),
    subscription: z.object({
        endpoint: z.string().url().max(2000).refine((v) => v.startsWith('https://'), 'Push endpoints are https URLs'),
        expirationTime: z.number().nullable().optional(),
        keys: z.object({ p256dh: z.string().min(16).max(200), auth: z.string().min(8).max(100) }),
    }).describe('The `PushSubscription` returned by `pushManager.subscribe()` (its JSON form: `endpoint`, `expirationTime`, `keys.p256dh`, `keys.auth`). The endpoint must be https.'),
    device_name: z.string().trim().max(120).nullable().optional().describe('Label for the device list. Defaults to the browser and OS from the user agent, e.g. `Chrome on Windows`.'),
    app_version: z.string().trim().max(40).nullable().optional().describe('Version of your app that registered the device.'),
    locale: z.string().trim().max(20).nullable().optional().describe('Browser locale, e.g. `en-US`.'),
});
export type RegisterPushDeviceInput = z.infer<typeof RegisterPushDeviceSchema>;

export const PushDeviceIdSchema = z.object({ id: z.string().uuid() });

/** Own digest history (mockup 14 "Quiet hours and digests"). */
export const MyDigestQuerySchema = BaseListQuerySchema.extend({
    limit: z.coerce.number().int().min(1).max(100).optional().default(20).describe('Page size (1–100, default 20).'),
    status: z.nativeEnum(NotificationDigestStatus).optional().describe('Only digests in this status.'),
});
export type MyDigestQuery = z.infer<typeof MyDigestQuerySchema>;
