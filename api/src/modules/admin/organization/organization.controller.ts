import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ModuleKey } from 'generated/prisma';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, Public, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import type { IncomingFile } from '@/modules/files/interfaces/documents.interface';
import { OrganizationService } from './organization.service';
import { LOGO_MAX_BYTES, OrganizationLogoService } from './organization-logo.service';
import { LogoVariantSchema, ModuleKeySchema, ModuleToggleDto, UpdateBrandingDto, UpdateOrganizationDto } from './dto/organization.dto';
import { LogoVariant } from './interfaces/organization-logo.interface';

@ApiTags('Admin · Organization')
@ApiBearerAuth()
@Controller('organization')
@UseGuards(JwtGuard, PermissionsGuard)
export class OrganizationController {
    constructor(private readonly organization: OrganizationService, private readonly logos: OrganizationLogoService) { }

    @Get()
    @RequireAnyPermission('organizations.settings.manage', 'organizations.branding.manage')
    @ApiOperation({
        summary: 'Get the organization',
        description: [
            'Returns the profile of the organization you are working in: legal and display names, contact details, postal `address`, `tax_identifiers`, regional defaults (`default_currency`, `default_timezone`, `default_language`, `date_format`, `week_start`) and the `branding` object.',
            '',
            'Logos are returned as `logo_url` and `logo_dark_url`, public versioned URLs you can use directly in an `<img>` tag (`null` when no logo is set).',
        ].join('\n'),
    })
    get(@CurrentOrg() ctx: OrgContext) {
        return this.organization.get(ctx);
    }

    @Patch()
    @RequirePermission('organizations.settings.manage')
    @ApiOperation({
        summary: 'Update the organization',
        description: [
            'Updates the organization profile and regional defaults. Send only the fields you want to change; the full, updated organization is returned.',
            '',
            '- An empty string for `website` or `contact_email` clears it.',
            '- `address` and `tax_identifiers` replace the stored object. Blank lines are dropped; send `null` (or only blank lines) to clear it.',
            '- Setting `country` for the first time creates the starter data that depends on it, such as default tax rates.',
            '',
            'Records an `organization.updated` audit event with the before and after values of the changed fields and emits the `organizations.organization.updated` event to webhooks and automations.',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Body() dto: UpdateOrganizationDto) {
        return this.organization.update(ctx, dto);
    }

    @Delete()
    @RequirePermission('organizations.organization.delete')
    @ApiOperation({
        summary: 'Remove the organization',
        description: [
            'Removes the organization you are working in (the `x-organization-id` header), for every member at once. It disappears from everyone\'s organization list; sessions, API keys and MCP connections stop reaching it, and members whose default it was open their next session in another organization.',
            '',
            'The organization is marked `PENDING_DELETION` and its stored files (documents, imports, exports, logos) are deleted from storage by a background job within minutes. Its database rows stay hidden until `deletion_scheduled_at` (7 days), then an hourly job erases the organization and all its data. This cannot be undone: export anything you need first.',
            '',
            'Only holders of `organizations.organization.delete` (the Owner role) can do it; it cannot be delegated. Records an `organization.deletion_requested` audit event and emits `organizations.organization.deletion_requested`.',
            '',
            '**Errors.** `400` `last_organization` when it is your only organization: create or join another one first.',
        ].join('\n'),
    })
    remove(@CurrentOrg() ctx: OrgContext) {
        return this.organization.remove(ctx);
    }

    @Patch('branding')
    @RequirePermission('organizations.branding.manage')
    @ApiOperation({
        summary: 'Update branding',
        description: [
            'Updates the brand colors, the footer used on customer-facing documents and emails, and whether the branding applies to the customer portal. Logos are uploaded with the separate logo endpoints.',
            '',
            'Fields you omit keep their value; an empty string removes a setting. Returns the full organization. Records an `organization.updated` audit event (section `branding`) and emits `organizations.branding.updated`.',
        ].join('\n'),
    })
    branding(@CurrentOrg() ctx: OrgContext, @Body() dto: UpdateBrandingDto) {
        return this.organization.updateBranding(ctx, dto);
    }

    @Post('branding/logo/:variant')
    @RequirePermission('organizations.branding.manage')
    @ApiConsumes('multipart/form-data')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: LOGO_MAX_BYTES, files: 1 } }))
    @ApiParam({ name: 'variant', enum: ['light', 'dark'], description: 'Which logo to set: `light` for light backgrounds, `dark` for dark backgrounds.' })
    @ApiBody({ schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary', description: 'PNG, JPG or WebP image, at most 5 MB.' } } } })
    @ApiOperation({
        summary: 'Upload a logo',
        description: [
            'Uploads the light or dark logo as `multipart/form-data` in the `file` field, replacing the current one. The type is checked from the file contents, not the declared MIME type: PNG, JPG and WebP are accepted, SVG is not.',
            '',
            'The new logo gets a new versioned URL in `logo_url` / `logo_dark_url`; the previous file is deleted and its URL starts returning `404`. Returns the full organization and records an audit event.',
            '',
            '**Errors.** `400` `file_required` when no file is sent, `file_too_large` above 5 MB, `unsupported_file_type` for any other format.',
        ].join('\n'),
    })
    uploadLogo(@CurrentOrg() ctx: OrgContext, @Param('variant', new ZodValidationPipe(LogoVariantSchema)) variant: LogoVariant, @UploadedFile() file: IncomingFile) {
        return this.logos.upload(ctx, variant, file);
    }

    @Delete('branding/logo/:variant')
    @RequirePermission('organizations.branding.manage')
    @ApiParam({ name: 'variant', enum: ['light', 'dark'], description: 'Which logo to remove: `light` or `dark`.' })
    @ApiOperation({
        summary: 'Remove a logo',
        description: 'Removes the light or dark logo and deletes the stored file; its public URL starts returning `404`. Returns the full organization. Calling it when no logo is set is a no-op that returns the organization unchanged.',
    })
    removeLogo(@CurrentOrg() ctx: OrgContext, @Param('variant', new ZodValidationPipe(LogoVariantSchema)) variant: LogoVariant) {
        return this.logos.remove(ctx, variant);
    }

    @Get('logos/:orgId/:variant/:logoId')
    @Public()
    @ApiParam({ name: 'orgId', description: 'ID of the organization (UUID).' })
    @ApiParam({ name: 'variant', enum: ['light', 'dark'], description: 'Logo variant: `light` or `dark`.' })
    @ApiParam({ name: 'logoId', description: 'Version ID of the logo (UUID), taken from `logo_url` or `logo_dark_url`.' })
    @ApiOperation({
        summary: 'Download a public logo',
        description: [
            'Streams the image of an organization logo. No authentication is needed, so the URL works in emails, the customer portal and public pages. You normally do not build this URL yourself: use `logo_url` or `logo_dark_url` from the organization.',
            '',
            'Each upload gets a new ID, so responses are cached as immutable for a year. A logo that has been replaced or removed answers `404` `logo_not_found`.',
        ].join('\n'),
    })
    async logo(@Param('orgId', ParseUUIDPipe) orgId: string, @Param('variant', new ZodValidationPipe(LogoVariantSchema)) variant: LogoVariant, @Param('logoId', ParseUUIDPipe) logoId: string, @Res() res: Response) {
        const { stream, mime } = await this.logos.stream(orgId, variant, logoId);
        res.setHeader('Content-Type', mime);
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        stream.on('error', () => { if (!res.headersSent) res.status(404); res.end(); });
        stream.pipe(res);
    }

    @Get('modules')
    @RequirePermission('organizations.modules.manage')
    @ApiOperation({
        summary: 'List modules',
        description: [
            'Lists every product module with its status for the organization. Modules without an explicit setting are enabled.',
            '',
            'Each entry has `module`, `enabled`, `enabled_at`, `disabled_at`, `locked` (`true` for modules that cannot be switched off, such as `ADMINISTRATION`), `members_blocked` (active members whose own access to the module is turned off) and `active_members`.',
        ].join('\n'),
    })
    modules(@CurrentOrg() ctx: OrgContext) {
        return this.organization.modules(ctx);
    }

    @Put('modules/:module')
    @RequirePermission('organizations.modules.manage')
    @ApiParam({ name: 'module', description: 'Module key, for example `CRM`, `FINANCE` or `BOARDS`. See the list modules endpoint for all values.' })
    @ApiOperation({
        summary: 'Enable or disable a module',
        description: [
            'Turns a module on or off for the whole organization. While a module is off, nobody in the organization holds its permissions, so its screens, API endpoints and MCP tools are refused. Nothing is deleted: the data is available again once the module is re-enabled.',
            '',
            'Permission caches are refreshed immediately. Records an `organization.module_enabled` or `organization.module_disabled` audit event and emits `organizations.module.enabled` / `organizations.module.disabled`. Returns the module setting.',
            '',
            '`400` `module_locked` when you try to disable `ADMINISTRATION`.',
        ].join('\n'),
    })
    setModule(@CurrentOrg() ctx: OrgContext, @Param('module', new ZodValidationPipe(ModuleKeySchema)) module: ModuleKey, @Body() dto: ModuleToggleDto) {
        return this.organization.setModule(ctx, module, dto.enabled);
    }
}
