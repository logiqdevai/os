import { Body, Controller, Get, Header, HttpCode, Param, Post, Query, Req, Res } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiProperty, ApiQuery, ApiTags } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MaxLength } from 'class-validator';
import type { Request, Response } from 'express';
import { ConfigService } from '@nestjs/config';
import { SSO_STATE_COOKIE, SsoRedirect, SsoSignInService } from '../sso/sso-sign-in.service';
import { SsoLogoutService } from '../sso/sso-logout.service';
import { SIGN_IN_TTL_SECONDS } from '../sso/sso-protocols';

class SsoDiscoverDto {
    @ApiProperty({ example: 'ana@agency.com', description: 'Email address the person wants to sign in with.' }) @IsEmail() @MaxLength(320) email: string;
    /** In-app path to open after signing in. */
    @ApiProperty({ required: false, example: '/crm/deals', description: 'In-app path (starting with `/`) to open after signing in.' }) @IsOptional() @IsString() @MaxLength(500) next?: string;
}

class SsoExchangeDto {
    @ApiProperty({ description: 'Single-use token from the `sso_token` URL fragment the browser lands on after the identity provider.' }) @IsString() @MaxLength(4000) token: string;
}

const meta = (req: Request) => ({ ip_address: req.ip ?? null, user_agent: (req.headers['user-agent'] as string) ?? null });

/**
 * Public SSO sign-in endpoints (01 §6, §69). The browser is redirected here and back; the app only calls `discover` and
 * `exchange`. Admin configuration lives at /sso-configurations (organizations.sso.manage).
 */
@ApiTags('Authentication · Single sign-on')
@Controller('auth/sso')
export class SsoAuthController {
    constructor(
        private readonly sso: SsoSignInService,
        private readonly logout: SsoLogoutService,
        private readonly config: ConfigService,
    ) { }

    @Post('discover')
    @HttpCode(200)
    @ApiOperation({
        summary: 'Discover single sign-on for an email',
        description: [
            'Checks whether an email address should sign in with single sign-on. The email\'s domain is matched against verified organization domains that have an enabled identity provider.',
            '',
            'Returns `{ sso: false }` when there is none. Otherwise it returns `sso: true`, the `organization_name` and a `start_url`: send the browser there to begin the sign-in (it carries the email as a login hint and `next` when given). No authentication; limited to 30 requests per IP address per 5 minutes.',
        ].join('\n'),
    })
    discover(@Body() dto: SsoDiscoverDto, @Req() req: Request) {
        return this.sso.discover(dto.email, dto.next ?? null, meta(req));
    }

    @Get('start')
    @ApiQuery({ name: 'config', required: false, description: 'ID of the identity provider configuration (UUID). Use the `start_url` from discovery rather than building it.', schema: { type: 'string' } })
    @ApiQuery({ name: 'login_hint', required: false, description: 'Email address passed to the identity provider to prefill its sign-in.', schema: { type: 'string' } })
    @ApiQuery({ name: 'next', required: false, description: 'In-app path to open after signing in.', schema: { type: 'string' } })
    @ApiQuery({ name: 'test', required: false, description: 'Signed test token issued to administrators for a test sign-in, used instead of `config`.', schema: { type: 'string' } })
    @ApiOperation({
        summary: 'Start a single sign-on',
        description: [
            'Browser endpoint, not for API clients. Sets a short-lived, encrypted HttpOnly state cookie (10 minutes) and answers `303` with a redirect to the identity provider (SAML or OpenID Connect with PKCE).',
            '',
            'When the provider is unknown or disabled the browser is sent back to the app\'s sign-in page with an `sso_error` query value such as `sso_not_available`. With a `test` token the result of the test sign-in is saved for the administrator instead of signing anyone in. Limited to 60 requests per IP address per 5 minutes.',
        ].join('\n'),
    })
    async start(@Query() query: Record<string, string>, @Req() req: Request, @Res() res: Response) {
        this.redirect(res, await this.sso.start({ config: query.config, test: query.test, next: query.next, login_hint: query.login_hint }, meta(req)));
    }

    @Get('oidc/:id/callback')
    @ApiParam({ name: 'id', description: 'ID of the identity provider configuration (UUID).' })
    @ApiOperation({
        summary: 'OpenID Connect callback',
        description: [
            'Redirect URI to register at the OpenID Connect provider. The provider sends the browser here with the authorization code; the API checks the state cookie, exchanges the code and validates the ID token.',
            '',
            'On success the browser is redirected (`303`) to the app\'s sign-in page with a single-use `sso_token` in the URL fragment, which the app trades at `POST /auth/sso/exchange`. The person must use an email on a verified domain of the organization; new members are provisioned just in time when the provider and domain allow it, and group mappings update their roles, teams and branches. Failures redirect with an `sso_error` code and are audited.',
        ].join('\n'),
    })
    async oidcCallback(@Param('id') id: string, @Query() query: Record<string, unknown>, @Req() req: Request, @Res() res: Response) {
        this.redirect(res, await this.sso.oidcCallback(id, query, this.stateCookie(req), meta(req)));
    }

    @Post('saml/:id/acs')
    @ApiParam({ name: 'id', description: 'ID of the identity provider configuration (UUID).' })
    @ApiBody({ description: 'Form post from the identity provider (HTTP-POST binding).', schema: { type: 'object', properties: { SAMLResponse: { type: 'string', description: 'Base64-encoded SAML response.' }, RelayState: { type: 'string', description: 'State value sent with the authentication request.' } } } })
    @ApiOperation({
        summary: 'SAML assertion consumer service',
        description: [
            'Assertion consumer service (ACS) URL to register at the SAML identity provider. The provider posts the signed `SAMLResponse` here; the API checks the state cookie, the signature, the request id and that the assertion was not used before.',
            '',
            'On success the browser is redirected (`303`) to the app with a single-use `sso_token` in the URL fragment, exactly as for OpenID Connect, with the same domain, provisioning and group mapping rules. Failures redirect with an `sso_error` code and are audited.',
        ].join('\n'),
    })
    async samlAcs(@Param('id') id: string, @Body() body: Record<string, unknown>, @Req() req: Request, @Res() res: Response) {
        this.redirect(res, await this.sso.samlCallback(id, body ?? {}, this.stateCookie(req), meta(req)));
    }

    @Get('saml/:id/metadata')
    @Header('Content-Type', 'application/samlmetadata+xml; charset=utf-8')
    @ApiParam({ name: 'id', description: 'ID of the SAML identity provider configuration (UUID).' })
    @ApiOperation({
        summary: 'Get SAML service provider metadata',
        description: 'Returns the service provider metadata XML (`application/samlmetadata+xml`) for one SAML configuration: entity id, ACS and single logout URLs, and the signing certificate when one is configured. Upload it to the identity provider when setting up the connection. No authentication. `404` `sso_configuration_not_found` for an unknown or non-SAML configuration.',
    })
    metadata(@Param('id') id: string) {
        return this.sso.metadata(id);
    }

    @Get('saml/:id/slo')
    @ApiParam({ name: 'id', description: 'ID of the SAML identity provider configuration (UUID).' })
    @ApiOperation({
        summary: 'SAML single logout with redirect binding',
        description: [
            'Single logout service URL for the HTTP-Redirect binding. It handles two messages from the identity provider, verifying the signature over the raw query string:',
            '',
            '- a `LogoutRequest` started at the provider: every matching session of the person is revoked, the event is audited as `sso.single_logout`, and the browser is redirected back to the provider with a `LogoutResponse`;',
            '- the `LogoutResponse` to a sign-out started in the app: the browser goes to the sign-in page.',
            '',
            'Invalid messages redirect to the sign-in page with an `sso_error` code.',
        ].join('\n'),
    })
    async samlSloRedirect(@Param('id') id: string, @Req() req: Request, @Res() res: Response) {
        // The signature covers the raw, still URL-encoded query string, so it is passed as received.
        const query = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?') + 1) : '';
        this.redirect(res, { location: await this.logout.samlSlo(id, { query }, meta(req)) });
    }

    @Post('saml/:id/slo')
    @ApiParam({ name: 'id', description: 'ID of the SAML identity provider configuration (UUID).' })
    @ApiBody({ description: 'Form post from the identity provider (HTTP-POST binding).', schema: { type: 'object', properties: { SAMLRequest: { type: 'string', description: 'Base64-encoded LogoutRequest.' }, SAMLResponse: { type: 'string', description: 'Base64-encoded LogoutResponse.' }, RelayState: { type: 'string' } } } })
    @ApiOperation({
        summary: 'SAML single logout with POST binding',
        description: 'Single logout service URL for the HTTP-POST binding. Behaves like the redirect binding: a provider-initiated `LogoutRequest` revokes the person\'s matching sessions and is answered with a `LogoutResponse`; the response to an app-initiated sign-out sends the browser to the sign-in page.',
    })
    async samlSloPost(@Param('id') id: string, @Body() body: Record<string, unknown>, @Req() req: Request, @Res() res: Response) {
        this.redirect(res, { location: await this.logout.samlSlo(id, { body: body ?? {} }, meta(req)) });
    }

    @Get('oidc/:id/logout')
    @ApiParam({ name: 'id', description: 'ID of the OpenID Connect identity provider configuration (UUID).' })
    @ApiOperation({
        summary: 'OpenID Connect post-logout redirect',
        description: 'Post-logout redirect URI to register at the OpenID Connect provider. After the provider ends its session (following the `sso_logout_url` from sign-out), it sends the browser here and the API redirects to the app\'s sign-in page.',
    })
    oidcLoggedOut(@Res() res: Response) {
        this.redirect(res, { location: this.logout.oidcLoggedOut() });
    }

    @Post('exchange')
    @HttpCode(200)
    @ApiOperation({
        summary: 'Exchange a single sign-on token for a session',
        description: [
            'Trades the `sso_token` from the URL fragment for a normal session (same shape as `POST /auth/email/login`), plus `next`, the in-app path to open. If the user has two-step verification on, the response is the MFA step (`mfa_required`, `mfa_token`) instead; finish it at `POST /auth/mfa/verify`.',
            '',
            'The token is valid for 2 minutes and works once. Signing in through an organization\'s identity provider makes that organization the user\'s default. Limited to 30 requests per IP address per 5 minutes. `401` `sso_exchange_invalid` for an expired or malformed token, `401` `sso_exchange_used` when it was already used.',
        ].join('\n'),
    })
    exchange(@Body() dto: SsoExchangeDto, @Req() req: Request) {
        return this.sso.exchange(dto.token, meta(req));
    }

    // ---------------------------------------------------------------------------------------------

    /**
     * The SAML response arrives as a cross-site POST, so the state cookie must be `SameSite=None; Secure` (allowed on
     * https and on http://localhost). Plain-http hosts other than localhost fall back to Lax (OIDC only).
     */
    private redirect(res: Response, result: SsoRedirect) {
        const api = new URL(this.config.get<string>('API_URL') ?? 'http://localhost:3000');
        const secure = api.protocol === 'https:' || api.hostname === 'localhost' || api.hostname === '127.0.0.1';
        const options = { httpOnly: true, secure, sameSite: (secure ? 'none' : 'lax') as 'none' | 'lax', path: '/' };
        if (result.cookie) res.cookie(SSO_STATE_COOKIE, result.cookie, { ...options, maxAge: SIGN_IN_TTL_SECONDS * 1000 });
        else if (result.cookie === null) res.clearCookie(SSO_STATE_COOKIE, options);
        res.setHeader('Cache-Control', 'no-store');
        res.redirect(303, result.location);
    }

    private stateCookie(req: Request): string | undefined {
        const header = req.headers.cookie ?? '';
        for (const part of header.split(';')) {
            const [name, ...rest] = part.trim().split('=');
            if (name === SSO_STATE_COOKIE) return decodeURIComponent(rest.join('='));
        }
        return undefined;
    }
}
