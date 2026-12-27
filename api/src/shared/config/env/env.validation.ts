import { z } from 'zod';
import { parseCorsUrls } from '../cors';

const EnvSchema = z.object({
    NODE_ENV: z.enum(['local', 'development', 'test', 'staging', 'production']),
    PORT: z.coerce.number().default(3000),
    APP_URL: z.string().url().optional(),
    LANDING_URL: z.string().url().optional(),
    CORS_URLS: z.preprocess(
        parseCorsUrls,
        z.array(z.string().url()).optional(),
    ),
    API_URL: z.string().url().optional(),
    DATABASE_URL: z.string().url(),
    REDIS_URL: z.string().url(),
    CACHE_TTL_SECONDS: z.coerce.number().optional(),
    JWT_SECRET: z.string(),
    JWT_EXPIRATION_TIME: z.string().optional(),
    RESEND_API_KEY: z.string().optional(),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().optional(),
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),
    SMTP_SECURE: z.enum(['true', 'false']).optional(),
    SMTP_FROM: z.string().optional(),
    SMTP_FROM_NAME: z.string().optional(),
    TWILIO_ACCOUNT_SID: z.string().optional(),
    TWILIO_AUTH_TOKEN: z.string().optional(),
    GOOGLE_MAPS_API_KEY: z.string().optional(),
    GCS_PROJECT_ID: z.string().optional(),
    GCS_BUCKET_NAME: z.string().optional(),
    GCS_API_ENDPOINT: z.union([z.string().url(), z.literal('')]).optional(),
    GCS_CREDENTIALS_JSON_BASE64: z.string().optional(),
    GCS_CREDENTIALS: z.string().optional(),
    STRIPE_PUBLISHABLE_KEY: z.string().optional(),
    STRIPE_SECRET_KEY: z.string().optional(),
    STRIPE_WEBHOOK_SECRET: z.string().optional(),
    OPENAI_API_KEY: z.string().optional(),
    /** Composio project API key: Google Calendar / Microsoft 365 connections (19 §7). */
    COMPOSIO_API_KEY: z.string().optional(),
    /** Secret of the Composio webhook subscription (POST /webhooks/composio); without it pushes are ignored and sync polls. */
    COMPOSIO_WEBHOOK_SECRET: z.string().optional(),
    /** Optional fixed Composio auth configs; when unset the API finds or creates a Composio-managed one per toolkit. */
    BULL_BOARD_USER: z.string().optional(),
    BULL_BOARD_PASSWORD: z.string().optional(),
    /** Production only: `true` exposes Swagger at /api (it is always on in other environments). */
    SWAGGER_ENABLED: z.enum(['true', 'false']).optional(),
    /** Number of proxies in front of the API that append to X-Forwarded-For (default 1 in production, 0 elsewhere). */
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).optional(),
}).superRefine((env, ctx) => {
    // A guessable signing secret lets anyone mint sessions: production needs a long random one.
    if (env.NODE_ENV === 'production' && (env.JWT_SECRET.length < 32 || /^(supersecret|secret|changeme)$/i.test(env.JWT_SECRET))) {
        ctx.addIssue({ code: 'custom', path: ['JWT_SECRET'], message: 'JWT_SECRET must be a random string of at least 32 characters in production' });
    }
});

export function validateEnv(config: Record<string, unknown>) {
    const parsed = EnvSchema.safeParse(config);

    if (!parsed.success) {
        console.error(parsed.error.format());
        throw new Error('Invalid environment variables');
    }

    return parsed.data;
}

export type EnvConfig = z.infer<typeof EnvSchema>;
