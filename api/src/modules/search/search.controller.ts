import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireOrgMember } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { GlobalSearchQuery, GlobalSearchQuerySchema } from '@/shared/search/dto/global-search.schema';
import { GlobalSearchService } from '@/shared/search/search.service';

/**
 * Global search (app bar). Open to every member: each record type is searched only with one of its read keys, in the
 * caller's scope, for enabled modules (GlobalSearchService), so a member without any read key gets no results.
 */
@ApiTags('Platform · Search')
@ApiBearerAuth()
@Controller('search')
@UseGuards(JwtGuard, PermissionsGuard)
export class SearchController {
    constructor(private readonly search: GlobalSearchService) { }

    @Get()
    @RequireOrgMember()
    @ApiOperation({
        summary: 'Search across apps',
        description: [
            'Runs one free-text search across every app you can open and returns the matches grouped per app. `q` (at least 2 characters) is matched case-insensitively against titles, names, descriptions and message text, against references such as `INV-2026-001` or `TCK-104`, and against record ids.',
            '',
            "**Scope.** A record type is searched only when its app is enabled for the organization and you hold one of its read keys, and its results are narrowed exactly like the app's own lists (owner, team, project, channel membership and so on). End-to-end encrypted messages are never searched. A member without any read key gets no results.",
            '',
            '**Filters.** `modules` and `types` (comma-separated) restrict the search to some apps or record types. `limit` sets the results per record type: 5 by default, 20 when you narrow by app or type.',
            '',
            '**Response.** `groups` holds one entry per app with `items` (each with `type`, `id`, `title`, `subtitle`, a `snippet` around the match, `route` and `exact`) and `has_more`. Exact id or reference matches come first, then titles starting with the text; groups are ordered by their best match. `total` counts the items returned.',
        ].join('\n'),
    })
    find(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(GlobalSearchQuerySchema)) query: GlobalSearchQuery) {
        return this.search.search(ctx, query);
    }

    @Get('scopes')
    @RequireOrgMember()
    @ApiOperation({
        summary: 'List searchable apps and record types',
        description: 'Returns the apps you can search, each with the record types you hold a read key for (`type`, `label`, `plural`). Use the `module` and `type` values as the `modules` and `types` filters of Search across apps.',
    })
    scopes(@CurrentOrg() ctx: OrgContext) {
        return { data: this.search.scopes(ctx) };
    }
}
