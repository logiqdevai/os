import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/core/databases/prisma/prisma.service';

/** Most sidebar favorites a person can keep. */
export const NAV_FAVORITES_MAX = 50;
/** Most favorite apps (the rail lists about 20 apps). */
export const APP_FAVORITES_MAX = 30;

export interface AccountPreferencesDto {
    /** Ordered in-app paths of sidebar items (e.g. "/crm/deals"); replaces the whole list. */
    nav_favorites?: string[];
    /** Ordered app ids of the main rail's Favorites group (e.g. "crm"); replaces the whole list. */
    app_favorites?: string[];
}

/**
 * 01 §127 — the signed-in user's own preferences (UserPreference, one row per user; no row = defaults).
 * Personal settings, not permissions: self-service for the signed-in user only. They follow the user across devices and
 * organizations; the app hides favorites the active organization does not offer.
 */
@Injectable()
export class AccountPreferencesService {
    constructor(private readonly prisma: PrismaService) { }

    async get(userId: string) {
        const row = await this.prisma.userPreference.findUnique({ where: { user_id: userId }, select: { nav_favorites: true, app_favorites: true } });
        return { nav_favorites: row?.nav_favorites ?? [], app_favorites: row?.app_favorites ?? [] };
    }

    async update(userId: string, dto: AccountPreferencesDto) {
        const data = {
            ...(dto.nav_favorites !== undefined && { nav_favorites: [...new Set(dto.nav_favorites.map((p) => p.trim()))] }),
            ...(dto.app_favorites !== undefined && { app_favorites: [...new Set(dto.app_favorites.map((a) => a.trim()))] }),
        };
        await this.prisma.userPreference.upsert({ where: { user_id: userId }, update: data, create: { user_id: userId, ...data } });
        return this.get(userId);
    }
}
