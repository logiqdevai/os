import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { ExpressAdapter } from '@bull-board/express';
import { AppModule } from './app.module';
import { BULL_BOARD_ADAPTER } from './core/queues/queues.constants';
import { BULL_BOARD_PATH } from './core/queues/bull-board.module';
import { bullBoardAuthMiddleware } from './core/queues/bull-board.middleware';
import { parseCorsUrls, resolveCorsOrigins } from './shared/config/cors';
import { AllExceptionsFilter } from './shared/filters/all-exceptions.filter';
import { mediaJsonReplacer } from './shared/media/media-urls';
import { bodyParserErrorHandler, requestBodyGuard } from './shared/middleware/request-body.middleware';

const SWAGGER_PATH = 'api';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
  // Every JSON response swaps stored image keys (profile_photo_key, logo_key, logo_dark_key) for public URLs built from
  // API_URL. URLs are never stored, so one environment's host can never leak into another (shared/media/media-urls.ts).
  app.set('json replacer', mediaJsonReplacer);
  // API_URL is often the public URL behind a proxy that adds `/api`. Serve image URLs with or without that prefix so they
  // work both locally and behind the proxy.
  app.use((req: { url: string }, _res: unknown, next: () => void) => {
    if (req.url.startsWith('/api/auth/photos/') || req.url.startsWith('/api/organization/logos/')) req.url = req.url.slice(4);
    next();
  });
  // Proxies in front of the API that append the client address to X-Forwarded-For. Rate limits and audit IPs use
  // req.ip, so trusting a hop that does not exist lets any caller spoof their address. Production runs behind one
  // proxy (default 1); everywhere else the API is reached directly (default 0) unless TRUST_PROXY_HOPS says otherwise.
  const trustProxyHops = process.env.TRUST_PROXY_HOPS ? Number(process.env.TRUST_PROXY_HOPS) : process.env.NODE_ENV === 'production' ? 1 : 0;
  app.set('trust proxy', trustProxyHops);
  app.disable('x-powered-by');

  const isProduction = process.env.NODE_ENV === 'production';
  // Swagger is on outside production; in production only when SWAGGER_ENABLED=true (a conscious choice, 09 security).
  const swaggerEnabled = !isProduction || process.env.SWAGGER_ENABLED === 'true';

  const corsOrigins = resolveCorsOrigins({
    nodeEnv: process.env.NODE_ENV,
    corsUrls: parseCorsUrls(process.env.CORS_URLS),
    appUrl: process.env.APP_URL,
    landingUrl: process.env.LANDING_URL,
  });

  // Security headers. The API answers JSON, so the default CSP forbids everything and framing; Swagger UI gets
  // the minimum it needs (its own scripts, inline styles, data: images). File responses (downloads, previews, PDFs)
  // may be framed by the app/portal only (the document preview iframe); their content type is made safe by the files
  // module (risky types are served as text/plain or attachment, always with nosniff).
  const apiHelmet = helmet({
    contentSecurityPolicy: { useDefaults: false, directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'none'"], formAction: ["'none'"] } },
    crossOriginResourcePolicy: { policy: 'cross-origin' }, // logos / photos / public files are embedded by the app and portal
    crossOriginEmbedderPolicy: false,
    hsts: isProduction ? { maxAge: 31536000, includeSubDomains: true } : false,
    referrerPolicy: { policy: 'no-referrer' },
  });
  const swaggerHelmet = helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:', 'https:'], connectSrc: ["'self'"], fontSrc: ["'self'", 'data:'], frameAncestors: ["'none'"], baseUri: ["'self'"], formAction: ["'self'"], objectSrc: ["'none'"] },
    },
    crossOriginEmbedderPolicy: false,
    hsts: isProduction ? { maxAge: 31536000, includeSubDomains: true } : false,
    referrerPolicy: { policy: 'no-referrer' },
  });
  const fileHelmet = helmet({
    // Only frame-ancestors is set (below, by hand): a default-src on a PDF response can blank Chrome's PDF viewer.
    contentSecurityPolicy: false,
    xFrameOptions: false, // superseded by frame-ancestors
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginEmbedderPolicy: false,
    hsts: isProduction ? { maxAge: 31536000, includeSubDomains: true } : false,
    referrerPolicy: { policy: 'no-referrer' },
  });
  const fileFrameAncestors = `frame-ancestors ${[...new Set(["'self'", ...corsOrigins])].join(' ')}`;
  const isFilePath = (url: string) => /\/(download|preview|photos|logos)(\/|$)|pdf($|\?)|^\/(api\/)?files\/public\//.test(url);
  const isSwaggerPath = (url: string) => url === `/${SWAGGER_PATH}` || url.startsWith(`/${SWAGGER_PATH}/`) || url.startsWith(`/${SWAGGER_PATH}-json`) || url.startsWith(`/${SWAGGER_PATH}?`);
  app.use((req: { url: string }, res: unknown, next: () => void) => {
    const file = isFilePath(req.url);
    const headers = (swaggerEnabled && isSwaggerPath(req.url)) || req.url.startsWith(BULL_BOARD_PATH) ? swaggerHelmet : file ? fileHelmet : apiHelmet;
    if (file) (res as { setHeader: (name: string, value: string) => void }).setHeader('Content-Security-Policy', fileFrameAncestors);
    headers(req as any, res as any, next);
  });

  // Bull Board (queue dashboard) behind basic auth.
  const bullBoard = app.get<ExpressAdapter>(BULL_BOARD_ADAPTER);
  app.use(BULL_BOARD_PATH, bullBoardAuthMiddleware(app.get(ConfigService)), bullBoard.getRouter());
  // Body limits; parser errors (bad JSON, too large) answer as JSON errors, never Express' HTML page.
  // application/scim+json: SCIM 2.0 provisioning requests (/scim/v2) from identity providers.
  app.useBodyParser('json', { limit: '10mb', type: ['application/json', 'application/scim+json'] });
  app.useBodyParser('urlencoded', { limit: '1mb', extended: true, parameterLimit: 1000 });
  app.use(bodyParserErrorHandler);
  // Deeply nested / huge / NUL-containing bodies → 400/413 before validation and the database.
  app.use(requestBodyGuard);

  // One error shape with a stable `code`; never stack traces or database internals.
  app.useGlobalFilters(new AllExceptionsFilter());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Logiqdev OS API')
    .setDescription('REST API of Logiqdev OS. Authenticate with a user token or an API key (`lqk_…`). The MCP endpoint (`POST /mcp`) accepts only OAuth 2.1 access tokens (discovery at `/.well-known/oauth-protected-resource/mcp`). The organization comes from the credential (`X-Organization-Id` selects among a user\'s memberships).')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  if (swaggerEnabled) {
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup(SWAGGER_PATH, app, document);
  }

  const appCors = {
    origin: corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Organization-Id', 'X-Api-Key', 'X-Mcp-Client', 'X-Branch-Id', 'X-Portal-Membership-Id', 'X-Proposal-Access', 'X-Client-Active', 'X-Lq-Client'],
    // Headers the browser app reads from responses (CSV exports, file downloads).
    exposedHeaders: ['Content-Disposition', 'X-Record-Count', 'X-Row-Count'],
  };
  // 13 website chat widget: runs on customer sites, so any origin may call /support/widget/* without credentials;
  // the widget service checks the channel's allowed origins itself.
  const widgetCors = { origin: true, credentials: false, methods: ['GET', 'POST', 'OPTIONS'], allowedHeaders: ['Content-Type', 'X-Widget-Token'] };
  // MCP endpoint + its OAuth server (discovery, registration, token, revoke): MCP clients run anywhere (desktop apps,
  // browser-based inspectors), authenticate with bearer tokens and never use cookies, so any origin, no credentials.
  const mcpCors = {
    origin: true, credentials: false, methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Mcp-Protocol-Version', 'Mcp-Session-Id', 'Last-Event-ID', 'X-Mcp-Client'],
    exposedHeaders: ['WWW-Authenticate', 'Mcp-Session-Id', 'Mcp-Protocol-Version'],
  };
  const isMcpPath = (url = '') => /^\/(mcp|register|token|revoke|authorize)(\/|\?|$)|^\/\.well-known\/oauth-/.test(url);
  app.enableCors((req: { url?: string }, cb: (err: Error | null, options: typeof appCors | typeof widgetCors | typeof mcpCors) => void) =>
    cb(null, req.url?.startsWith('/support/widget/') ? widgetCors : isMcpPath(req.url) ? mcpCors : appCors),
  );

  app.enableShutdownHooks();
  const port = process.env.PORT ? Number(process.env.PORT) : 3000;
  await app.listen(port);
}
bootstrap();
