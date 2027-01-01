import { z } from 'zod';
import { ModuleKey, NotificationDigestFrequency } from 'generated/prisma';

export const PortalUploadFieldsSchema = z.object({
    title: z.string().trim().min(1).max(255).optional().describe('Document title (1–255 characters). Defaults to the file name.'),
    project_id: z.string().uuid().optional().describe('One of your visible projects to file the document under.'),
    description: z.string().max(2000).optional().describe('Short description of the file (up to 2,000 characters).'),
});

export type PortalUploadFields = z.infer<typeof PortalUploadFieldsSchema>;

export const PortalNotificationPreferencesSchema = z.object({
    email_enabled: z.boolean().optional().describe('Receive notifications by email.'),
    in_app_enabled: z.boolean().optional().describe('Receive notifications in the portal.'),
    digest_frequency: z.nativeEnum(NotificationDigestFrequency).optional().describe('How often email notifications are sent: `IMMEDIATE`, or bundled `HOURLY`, `DAILY` or `WEEKLY`.'),
    topics: z.array(z.object({ module: z.nativeEnum(ModuleKey), enabled: z.boolean() })).max(20).optional().describe('Topics to switch on or off, each with a `module` (such as `SUPPORT`, `PROJECTS`, `PROPOSALS`, `CONTRACTS`, `FINANCE`, `DOCUMENTS`) and `enabled`.'),
});

export type PortalNotificationPreferences = z.infer<typeof PortalNotificationPreferencesSchema>;
