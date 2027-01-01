import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { DomainsService } from './domains.service';
import { CreateDomainInput, CreateDomainSchema, DomainQuery, DomainQuerySchema, UpdateDomainInput, UpdateDomainSchema } from './dto/domain.dto';
import { AdminBody } from '@/shared/pipes/zod-body.pipe';

/** Verified email domains (01 §70). Every action needs organizations.domains.manage. */
@ApiTags('Admin · Domains')
@ApiBearerAuth()
@Controller('domains')
@UseGuards(JwtGuard, PermissionsGuard)
export class DomainsController {
    constructor(private readonly domains: DomainsService) { }

    @Get()
    @RequirePermission('organizations.domains.manage')
    @ApiOperation({
        summary: 'List domains',
        description: [
            'Returns a page of the email domains your organization has added, newest first by default; sort by `domain`, `created_at` or `status`. Filter by verification `status`; `search` matches part of the domain name.',
            '',
            'Each domain includes its verification `status`, `verified_at`, the result of the last DNS check (`dns_check`, `last_checked_at`), the `allow_discovery` and `auto_provision` settings, the `dns_record` to publish (`type`, `name`, `value`) and `members_using`: the number of active members whose email address is on that domain.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(DomainQuerySchema)) query: DomainQuery) {
        return this.domains.findAll(ctx, query);
    }

    @Get(':id')
    @RequirePermission('organizations.domains.manage')
    @ApiParam({ name: 'id', description: 'ID of the domain (UUID).' })
    @ApiOperation({
        summary: 'Get a domain',
        description: 'Returns one domain with its verification status, last DNS check result and the `dns_record` (TXT record name and value) to publish for verification. Answers `404` `domain_not_found` when the domain does not belong to your organization.',
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.domains.get(ctx, id);
    }

    @Post()
    @RequirePermission('organizations.domains.manage')
    @ApiOperation({
        summary: 'Add a domain',
        description: [
            'Adds an email domain in `PENDING` status and returns the DNS TXT record that proves you own it: name `_logiq-verify.<domain>`, value `lq-verify=<token>`. Publish the record at your DNS provider, then call the verify endpoint. You can pass a URL or an address like `@agency.com`; only the host name is kept, in lowercase.',
            '',
            'A domain can belong to only one organization. Answers `409` `domain_taken` when it is already added, by you or by another organization, and `400` `domain_not_verified` for `auto_provision: true` (turn it on after verification). Records the `domain.added` audit event.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body(AdminBody(CreateDomainSchema)) dto: CreateDomainInput) {
        return this.domains.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('organizations.domains.manage')
    @ApiParam({ name: 'id', description: 'ID of the domain (UUID).' })
    @ApiOperation({
        summary: 'Update a domain',
        description: 'Changes `allow_discovery` and/or `auto_provision`. Turning on `auto_provision` requires a verified domain, otherwise `400` `domain_not_verified`. Records the `domain.updated` audit event with before and after values.',
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(AdminBody(UpdateDomainSchema)) dto: UpdateDomainInput) {
        return this.domains.update(ctx, id, dto);
    }

    @Post(':id/verify')
    @HttpCode(200)
    @RequirePermission('organizations.domains.manage')
    @ApiParam({ name: 'id', description: 'ID of the domain (UUID).' })
    @ApiOperation({
        summary: 'Verify a domain',
        description: [
            'Looks up the TXT records of `_logiq-verify.<domain>` and of the domain itself right away and checks for the verification token. On a match the domain becomes `VERIFIED` (and keeps its first `verified_at`); otherwise it becomes `FAILED`, except that an already verified domain stays verified.',
            '',
            'The result is stored in `dns_check.txt`: `ok`, the record `name`, the `expected` value, up to 10 values `found` and an `error` of `record_not_found`, `record_mismatch`, `dns_timeout` or `dns_error`. DNS changes can take time to propagate, so retry later if the record was just added.',
            '',
            'Records `domain.verified` the first time it succeeds and `domain.verification_failed` on each failed check.',
        ].join('\n'),
    })
    verify(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.domains.verify(ctx, id);
    }

    @Delete(':id')
    @RequirePermission('organizations.domains.manage')
    @ApiParam({ name: 'id', description: 'ID of the domain (UUID).' })
    @ApiOperation({
        summary: 'Remove a domain',
        description: 'Deletes the domain permanently and frees it for other organizations; members keep their accounts. Answers `409` `domain_required_by_sso` when your security policy requires SSO and this is your only verified domain. Records the `domain.revoked` audit event and returns `{ success: true }`.',
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.domains.remove(ctx, id);
    }
}
