import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { SharesService } from '../services/shares.service';
import { CreateShareDto, ShareQuery, ShareQuerySchema, UpdateShareDto } from '../dto/shares.dto';
import { BigIntInterceptor } from '../utils/serialize.utils';

const SHARE_ID = { name: 'id', description: 'ID of the share (UUID).' };

/** Shares of documents and folders. */
@ApiTags('Files · Shares')
@ApiBearerAuth()
@Controller('files/shares')
@UseGuards(JwtGuard, PermissionsGuard)
@UseInterceptors(BigIntInterceptor)
export class SharesController {
    constructor(private readonly shares: SharesService) { }

    @Get()
    @RequirePermission('documents.documents.read')
    @ApiOperation({
        summary: 'List shares',
        description: [
            'Returns a paginated list of shares, newest first. With `documents.documents.share` you see every share in the organization; without it, or with `with_me=true`, you see only shares made to you or to one of your teams. Shares of documents you cannot see, or that are in the trash, are left out.',
            '',
            '**Filters.** `document_id`, `folder_id`, `subject_type`, `status`, and `links=true` for link shares only (`PUBLIC_LINK` and `EXTERNAL_EMAIL`). `search` matches the external email, document title and folder name.',
            '',
            'Active shares past their expiry are switched to `EXPIRED` before the list is built. Rows never contain the link token or password hash; `has_password` and `link_token_last4` tell them apart.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ShareQuerySchema)) query: ShareQuery) {
        return this.shares.findAll(ctx, query);
    }

    @Get('directory')
    @RequireAnyPermission('documents.documents.share', 'documents.documents.approve', 'documents.vault.manage')
    @ApiQuery({ name: 'search', required: false, description: 'Text to match against member email, display name, first or last name, and team name (case-insensitive).', schema: { type: 'string' } })
    @ApiOperation({
        summary: 'Search members and teams to share with',
        description: 'Returns up to 50 active internal `members` and up to 50 non-archived `teams` of the organization, for picking who to share with, who should approve a document or who gets vault access. Members are returned with basic profile fields only.',
    })
    directory(@CurrentOrg() ctx: OrgContext, @Query('search') search?: string) {
        return this.shares.directory(ctx, search);
    }

    @Post()
    @RequirePermission('documents.documents.share')
    @ApiOperation({
        summary: 'Share a document or folder',
        description: [
            'Shares exactly one document or one folder with a member, a team, a client-portal user, an external email address or anyone holding a public link (`subject_type`). Send the ID that matches the subject type: `membership_id`, `team_id`, `portal_user_id` or `external_email`.',
            '',
            '**Links.** `EXTERNAL_EMAIL` and `PUBLIC_LINK` shares get a secret link token. The response includes `link_token` and `share_url` only this once; store or send the URL yourself. The API does not email the recipient. Links can have a `password`, a maximum number of opens and downloads, and a pinned version.',
            '',
            '**Expiry.** Public links always expire: by default after the organization maximum, and never later than it (`400` `share_expiry_too_long`). Other shares use the organization default expiry when one is set.',
            '',
            '- `400` `share_target_required`, `external_email_required`, `share_expiry_past` or `share_password_not_link`',
            '- `403` `public_links_disabled` (organization policy) or `public_link_sensitive` (sensitive documents)',
            '- `404` for unknown members, teams, portal users, folders or versions',
            '',
            'Records a `document.shared` audit event and publishes `documents.document.shared`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateShareDto) {
        return this.shares.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('documents.documents.share')
    @ApiParam(SHARE_ID)
    @ApiOperation({
        summary: 'Update a share',
        description: 'Changes the permission, download setting, expiry or open and download limits of a share. Send `null` to clear an expiry or limit; public links must keep an expiry within the organization maximum (`400` `share_expiry_too_long`). Setting a new future expiry on an expired share makes it active again. Returns `409` `share_revoked` for revoked shares and `400` `share_expiry_past`. Records a `document.share_updated` audit event.',
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateShareDto) {
        return this.shares.update(ctx, id, dto);
    }

    @Post(':id/revoke')
    @RequirePermission('documents.documents.share')
    @ApiParam(SHARE_ID)
    @ApiOperation({
        summary: 'Revoke a share',
        description: 'Ends a share at once: the recipient loses access, and link URLs and signed download paths issued through the link stop working on their next request. A revoked share cannot be changed or reactivated; create a new share instead. Idempotent: revoking a revoked share returns it unchanged. Records a `document.share_revoked` audit event and publishes `documents.share.revoked`.',
    })
    revoke(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.shares.revoke(ctx, id);
    }
}
