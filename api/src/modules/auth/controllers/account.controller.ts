import { Body, Controller, Delete, Get, Headers, Param, ParseUUIDPipe, Patch, Post, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AccountDeletionService } from '../services/account-deletion.service';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';
import { Public } from '@/shared/authorization/decorators/require-permission.decorator';
import type { IncomingFile } from '@/modules/files/interfaces/documents.interface';
import { PROFILE_PHOTO_MAX_BYTES, ProfilePhotoService } from '../services/profile-photo.service';
import { AccountAppearanceService } from '../services/account-appearance.service';
import { AccountPreferencesService } from '../services/account-preferences.service';
import { UpdateAppearanceDto, DeleteAccountDto, UpdatePreferencesDto } from '../dto/account.dto';

/**
 * Own account: profile photo, preferences and per-organization appearance (01 §127). Self-service only — a user can never
 * change another user's photo or appearance, so these are scoped to the signed-in user instead of a permission key.
 */
@ApiTags('Authentication · Account')
@Controller('auth')
@UseGuards(JwtGuard)
export class AccountController {
    constructor(
        private readonly photos: ProfilePhotoService,
        private readonly appearance: AccountAppearanceService,
        private readonly preferences: AccountPreferencesService,
        private readonly deletion: AccountDeletionService,
    ) { }

    @Post('me/photo')
    @ApiBearerAuth()
    @ApiConsumes('multipart/form-data')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: PROFILE_PHOTO_MAX_BYTES, files: 1 } }))
    @ApiBody({ description: 'Multipart form with one image in the `file` field.', schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary', description: 'PNG, JPG, GIF or WebP image, at most 5 MB.' } } } })
    @ApiOperation({
        summary: 'Upload your profile photo',
        description: [
            "Uploads a profile photo for the signed-in user, replacing the current one. Send `multipart/form-data` with the image in the `file` field.",
            '',
            'The file type is checked against its content, not the declared MIME type: PNG, JPG, GIF and WebP are accepted, SVG is not. The response contains `profile_photo_url`, a public, versioned URL that works without a token. Replacing a photo deletes the old file, so its URL stops working. An audit event (`user.photo_added` or `user.photo_changed`) is recorded.',
            '',
            '**Errors.** `400` `file_required` when no file is sent, `file_too_large` above 5 MB, `unsupported_file_type` for any other format.',
        ].join('\n'),
    })
    uploadPhoto(@CurrentUser('id') userId: string, @UploadedFile() file: IncomingFile) {
        return this.photos.upload(userId, file);
    }

    @Delete('me/photo')
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Remove your profile photo',
        description: 'Deletes the signed-in user\'s profile photo and returns `{ "profile_photo_url": null }`. The old photo URL stops working and `user.photo_removed` is audited. Calling it when no photo is set succeeds and changes nothing.',
    })
    removePhoto(@CurrentUser('id') userId: string) {
        return this.photos.remove(userId);
    }

    @Get('me/deletion')
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Preview deleting your account',
        description: 'What deleting the signed-in account does to each of your organizations: `removed` (you are its only member: it is removed with its data and stored files), `left` (you leave it, your work stays as "Deleted user") or `blocked` (you are its only owner and others remain: make someone else an owner or remove it first). `requires_password` tells whether the delete call needs your password.',
    })
    deletionPreview(@CurrentUser('id') userId: string) {
        return this.deletion.preview(userId);
    }

    @Delete('me')
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Delete your account',
        description: 'Permanently deletes the signed-in account. Send one or more `reasons` (with `OTHER`, also `other_reason`), `confirm_email` and, when the account has a password, `password`. Organizations where you are the only member are removed with their stored files; in the others your membership ends and your work stays as "Deleted user". Your sign-in methods, sessions, devices, settings and photo are deleted and every session stops working. Fails with `sole_owner` (409) while you are the only owner of an organization with other members. Audited as `user.account_deleted`. Cannot be undone.',
    })
    deleteAccount(@CurrentUser('id') userId: string, @Body() dto: DeleteAccountDto) {
        return this.deletion.delete(userId, dto);
    }

    @Get('photos/:userId/:photoId')
    @Public()
    @ApiParam({ name: 'userId', description: 'ID of the user (UUID).' })
    @ApiParam({ name: 'photoId', description: 'Version id of the photo (UUID), taken from `profile_photo_url`.' })
    @ApiOperation({
        summary: 'Get a profile photo',
        description: [
            'Streams a user\'s current profile photo as an image. No authentication is needed, so the URL can be used directly in `<img>` tags and emails; you normally get it as `profile_photo_url` rather than building it.',
            '',
            'The URL is versioned: responses are cacheable for a year (`immutable`), and once the photo is replaced or removed the old URL answers `404` `photo_not_found`.',
        ].join('\n'),
    })
    async photo(@Param('userId', ParseUUIDPipe) userId: string, @Param('photoId', ParseUUIDPipe) photoId: string, @Res() res: Response) {
        const { stream, mime } = await this.photos.stream(userId, photoId);
        res.setHeader('Content-Type', mime);
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        stream.on('error', () => { if (!res.headersSent) res.status(404); res.end(); });
        stream.pipe(res);
    }

    @Get('me/appearance')
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Get your appearance settings',
        description: 'Returns the signed-in user\'s appearance in the organization named by the `x-organization-id` header: `color_mode`, `theme`, `primary_color`, `font_family`, `mono_font_family` and `font_size`. Appearance is kept per organization, so each workspace can look different. Values never set fall back to the defaults (`SYSTEM`, `DEFAULT`, no custom color, Inter, JetBrains Mono, 14). Without the header the defaults are returned with `organization_id: null`.',
    })
    getAppearance(@CurrentUser('id') userId: string, @Headers('x-organization-id') orgId?: string) {
        return this.appearance.get(userId, orgId || null);
    }

    @Patch('me/appearance')
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Update your appearance settings',
        description: [
            'Changes the signed-in user\'s appearance in the organization named by the `x-organization-id` header: `color_mode`, `theme`, `primary_color`, `font_family`, `mono_font_family` and `font_size`. Only the fields you send change; the response is the full, updated appearance.',
            '',
            'Any active member or customer portal user of the organization can set their own appearance. **Errors.** `403` `organization_required` without the header, `403` `not_a_member` when you do not belong to that organization.',
        ].join('\n'),
    })
    updateAppearance(@CurrentUser('id') userId: string, @Body() dto: UpdateAppearanceDto, @Headers('x-organization-id') orgId?: string) {
        return this.appearance.update(userId, orgId || null, dto);
    }

    @Get('me/preferences')
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Get your preferences',
        description: 'Returns the signed-in user\'s personal preferences: `nav_favorites` (pinned in-app paths) and `app_favorites` (pinned app ids), both empty arrays by default. Preferences belong to the user, not an organization, and follow them across devices. The same object is included as `preferences` in the session bootstrap.',
    })
    getPreferences(@CurrentUser('id') userId: string) {
        return this.preferences.get(userId);
    }

    @Patch('me/preferences')
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Update your preferences',
        description: 'Replaces the lists you send (`nav_favorites`, `app_favorites`) in the order given; omitted lists stay unchanged. Values are trimmed and duplicates removed. Returns the updated preferences.',
    })
    updatePreferences(@CurrentUser('id') userId: string, @Body() dto: UpdatePreferencesDto) {
        return this.preferences.update(userId, dto);
    }
}
