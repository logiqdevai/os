import type { ConfigService } from '@nestjs/config';

export const AppUrls = {
    billing: `${process.env.APP_URL}/dashboard/billing/account`,
    resetPassword: (token: string) =>
        `${process.env.APP_URL}/auth/reset-password?token=${encodeURIComponent(token)}`,
} as const;

export const ApiUrls = {
    api_url: process.env.API_URL,
} as const;

const withoutTrailingSlash = (url: string) => url.replace(/\/+$/, '');

/** Public address of the web app, without a trailing slash. */
export const appBaseUrl = (config: ConfigService) => withoutTrailingSlash(config.get<string>('APP_URL') || 'http://localhost:5173');

/** Public address of this API, without a trailing slash. */
export const apiBaseUrl = (config: ConfigService) => withoutTrailingSlash(config.get<string>('API_URL') || 'http://localhost:3000');

/** Link in an invitation email (members and portal users). */
export const invitationUrl = (config: ConfigService, token: string) => `${appBaseUrl(config)}/auth/invite/${token}`;
