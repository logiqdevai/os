import { Body, Controller, Get, Header, HttpCode, Param, Post, Query, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MaxLength } from 'class-validator';
import type { Request, Response } from 'express';
import { ConfigService } from '@nestjs/config';
import { SSO_STATE_COOKIE, SsoRedirect, SsoSignInService } from '../sso/sso-sign-in.service';
import { SsoLogoutService } from '../sso/sso-logout.service';
import { SIGN_IN_TTL_SECONDS } from '../sso/sso-protocols';

class SsoDiscoverDto {
    @ApiProperty({ example: 'ana@agency.com' }) @IsEmail() @MaxLength(320) email: string;
    /** In-app path to open after signing in. */
    @ApiProperty({ required: false, example: '/crm/deals' }) @IsOptional() @IsString() @MaxLength(500) next?: string;
}

class SsoExchangeDto {
    @ApiProperty() @IsString() @MaxLength(4000) token: string;
}

const meta = (req: Request) => ({ ip_address: req.ip ?? null, user_agent: (req.headers['user-agent'] as string) ?? null });

/**
 * Public SSO sign-in endpoints (01 §6, §69). The browser is redirected here and back; the app only calls `discover` and
 * `exchange`. Admin configuration lives at /sso-configurations (organizations.sso.manage).
 */
@ApiTags('Authentication')
@Controller('auth/sso')
export class SsoAuthController {
    constructor(
        private readonly sso: SsoSignInService,
        private readonly logout: SsoLogoutService,
        private readonly config: ConfigService,
    ) { }

    @Post('discover')
    @HttpCode(200)
    @ApiOperation({ summary: 'Find the single sign-on provider for an email (by its verified domain)' })
    discover(@Body() dto: SsoDiscoverDto, @Req() req: Request) {
        return this.sso.discover(dto.email, dto.next ?? null, meta(req));
    }

    @Get('start')
    @ApiOperation({ summary: 'Browser redirect: start the SAML / OIDC sign-in (or an admin test sign-in)' })
    async start(@Query() query: Record<string, string>, @Req() req: Request, @Res() res: Response) {
        this.redirect(res, await this.sso.start({ config: query.config, test: query.test, next: query.next, login_hint: query.login_hint }, meta(req)));
    }

    @Get('oidc/:id/callback')
    @ApiOperation({ summary: 'OpenID Connect redirect URI (authorization code + PKCE)' })
    async oidcCallback(@Param('id') id: string, @Query() query: Record<string, unknown>, @Req() req: Request, @Res() res: Response) {
        this.redirect(res, await this.sso.oidcCallback(id, query, this.stateCookie(req), meta(req)));
    }

    @Post('saml/:id/acs')
    @ApiOperation({ summary: 'SAML assertion consumer service (HTTP-POST binding)' })
    async samlAcs(@Param('id') id: string, @Body() body: Record<string, unknown>, @Req() req: Request, @Res() res: Response) {
        this.redirect(res, await this.sso.samlCallback(id, body ?? {}, this.stateCookie(req), meta(req)));
    }

    @Get('saml/:id/metadata')
    @Header('Content-Type', 'application/samlmetadata+xml; charset=utf-8')
    @ApiOperation({ summary: 'SAML service provider metadata for the identity provider' })
    metadata(@Param('id') id: string) {
        return this.sso.metadata(id);
    }

    @Get('saml/:id/slo')
    @ApiOperation({ summary: 'SAML single logout service (HTTP-Redirect): IdP-initiated LogoutRequest or the LogoutResponse to ours' })
    async samlSloRedirect(@Param('id') id: string, @Req() req: Request, @Res() res: Response) {
        // The signature covers the raw, still URL-encoded query string, so it is passed as received.
        const query = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?') + 1) : '';
        this.redirect(res, { location: await this.logout.samlSlo(id, { query }, meta(req)) });
    }

    @Post('saml/:id/slo')
    @ApiOperation({ summary: 'SAML single logout service (HTTP-POST)' })
    async samlSloPost(@Param('id') id: string, @Body() body: Record<string, unknown>, @Req() req: Request, @Res() res: Response) {
        this.redirect(res, { location: await this.logout.samlSlo(id, { body: body ?? {} }, meta(req)) });
    }

    @Get('oidc/:id/logout')
    @ApiOperation({ summary: 'OpenID Connect post-logout redirect URI (after RP-initiated logout at the provider)' })
    oidcLoggedOut(@Res() res: Response) {
        this.redirect(res, { location: this.logout.oidcLoggedOut() });
    }

    @Post('exchange')
    @HttpCode(200)
    @ApiOperation({ summary: 'Trade the single-use SSO token for a session (or the MFA step)' })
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
