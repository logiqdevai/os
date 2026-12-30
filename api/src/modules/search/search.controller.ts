import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireOrgMember } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { GlobalSearchQuery, GlobalSearchQuerySchema, GlobalSearchService } from '@/shared/search/search.service';

/**
 * Global search (app bar). Open to every member: each record type is searched only with one of its read keys, in the
 * caller's scope, for enabled modules (GlobalSearchService), so a member without any read key gets no results.
 */
@ApiTags('Search')
@ApiBearerAuth()
@Controller('search')
@UseGuards(JwtGuard, PermissionsGuard)
export class SearchController {
    constructor(private readonly search: GlobalSearchService) { }

    @Get()
    @RequireOrgMember()
    @ApiOperation({ summary: 'Search every app you can open: titles, names, descriptions, message text, references and ids; results grouped per app' })
    find(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(GlobalSearchQuerySchema)) query: GlobalSearchQuery) {
        return this.search.search(ctx, query);
    }

    @Get('scopes')
    @RequireOrgMember()
    @ApiOperation({ summary: 'Apps and record types you can search' })
    scopes(@CurrentOrg() ctx: OrgContext) {
        return { data: this.search.scopes(ctx) };
    }
}
