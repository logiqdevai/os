import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { ApiKeysService } from './api-keys.service';
import { ApiKeyQuery, ApiKeyQuerySchema, CreateApiKeyDto } from './dto/api-key.dto';

@ApiTags('Admin · API keys')
@ApiBearerAuth()
@Controller('api-keys')
@UseGuards(JwtGuard, PermissionsGuard)
export class ApiKeysController {
    constructor(private readonly keys: ApiKeysService) { }

    @Get()
    @RequirePermission('organizations.api_keys.manage')
    @ApiOperation({
        summary: 'List API keys',
        description: [
            'Returns a page of the organization\'s API keys, newest first by default; sort by `created_at`, `last_used_at` or `name`. Filter by `status` (`active`, `revoked`, `expired`) and `service_account_id`; `search` matches the key name or the start of its prefix.',
            '',
            'Each key includes its `key_prefix` (the first 12 characters, to recognise it), `scopes`, scope target, expiry, rotation due date, allowed IP ranges, `last_used_at`, `revoked_at`, the key it was rotated from, and its owner (a member or a service account). The secret itself is never returned after creation.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ApiKeyQuerySchema)) query: ApiKeyQuery) {
        return this.keys.findAll(ctx, query);
    }

    @Get(':id')
    @RequirePermission('organizations.api_keys.manage')
    @ApiParam({ name: 'id', description: 'ID of the API key (UUID).' })
    @ApiOperation({
        summary: 'Get an API key',
        description: 'Returns one API key with its owner, scopes, restrictions and usage timestamps. The secret is never included. Answers `404` `api_key_not_found` when the key does not belong to your organization.',
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.keys.findOne(ctx, id);
    }

    @Post()
    @RequirePermission('organizations.api_keys.manage')
    @ApiOperation({
        summary: 'Create an API key',
        description: [
            'Creates an API key for calling the REST API and MCP server from scripts and integrations. The response contains the plain `secret` (starting with `lqk_`) exactly once; only a hash is stored, so save it right away.',
            '',
            'The key is owned by you, or by a service account when you pass `service_account_id`. It acts with its owner\'s permissions, narrowed by `scopes` (permission keys or `prefix.*` globs) and by `scope_type`/`scope_id`; it can be limited to `allowed_ip_ranges` and given an `expires_at`.',
            '',
            '**Errors.** `400` `unknown_permission` for a scope that is not a permission key; `403` `scope_not_held` when a scope grants access you do not hold yourself (for a service account key, you must hold everything the key will be able to do); `404` `service_account_not_found`; `409` `service_account_inactive`; `400` `owner_required` when no member is behind the request and no service account is given; `400` `invalid_expiry` when `expires_at` is not in the future.',
            '',
            'Records the `api_key.created` audit event.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateApiKeyDto) {
        return this.keys.create(ctx, dto);
    }

    @Post(':id/rotate')
    @HttpCode(200)
    @RequirePermission('organizations.api_keys.manage')
    @ApiParam({ name: 'id', description: 'ID of the API key (UUID).' })
    @ApiOperation({
        summary: 'Rotate an API key',
        description: [
            'Issues a replacement key with the same name, owner, scopes, expiry and IP ranges, and revokes the old key immediately. The new key\'s `rotated_from_id` points to the old one, and its plain `secret` is returned once in the response. A rotation due date that has already passed is cleared.',
            '',
            'Errors: `404` `api_key_not_found`; `409` `api_key_revoked` for a revoked key; `409` `api_key_not_owner` when the key is someone else\'s personal key (revoke it instead). Records the `api_key.rotated` audit event.',
        ].join('\n'),
    })
    rotate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.keys.rotate(ctx, id);
    }

    @Post(':id/revoke')
    @HttpCode(200)
    @RequirePermission('organizations.api_keys.manage')
    @ApiParam({ name: 'id', description: 'ID of the API key (UUID).' })
    @ApiOperation({
        summary: 'Revoke an API key',
        description: 'Revokes a key so it can no longer authenticate. The key stays listed with `revoked_at` set. Revoking an already revoked key is a no-op that returns the key unchanged. Records the `api_key.revoked` audit event.',
    })
    revoke(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.keys.revoke(ctx, id);
    }
}
