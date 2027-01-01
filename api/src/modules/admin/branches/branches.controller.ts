import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { BranchesService } from './branches.service';
import { BranchQuery, BranchQuerySchema, CreateBranchDto, UpdateBranchDto } from './dto/branch.dto';

@ApiTags('Admin · Branches')
@ApiBearerAuth()
@Controller('branches')
@UseGuards(JwtGuard, PermissionsGuard)
export class BranchesController {
    constructor(private readonly branches: BranchesService) { }

    @Get()
    @RequirePermission('organizations.branches.read')
    @ApiOperation({
        summary: 'List branches',
        description: [
            'Returns the organization\'s branches as a flat list, ordered by `depth` (top-level branches first) and then by name, or by `created_at` when you sort by it. Build the tree from `parent_branch_id`, `path` (ancestor IDs joined by `/`) and `depth`. Default page size is 200, up to 500.',
            '',
            'Archived branches are left out unless you pass `archived=true`, which returns only archived ones. Filter by `status` and `kind`; `search` matches the name, code or city. Each branch includes its parent (`id`, `name`) and `_count` of current members, active teams and active child branches.',
            '',
            '**Visibility.** With `organizations.branches.read` at branch scope you only see the branches in your scope.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(BranchQuerySchema)) query: BranchQuery) {
        return this.branches.findAll(ctx, query);
    }

    @Get(':id')
    @RequirePermission('organizations.branches.read')
    @ApiParam({ name: 'id', description: 'ID of the branch (UUID).' })
    @ApiOperation({
        summary: 'Get a branch',
        description: 'Returns one branch with its parent, active child branches, managers, up to 100 current members (longest-serving first), active teams and the total member count in `_count.memberships`. Answers `404` `branch_not_found` when the branch does not exist or is outside your read scope.',
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.branches.findOne(ctx, id);
    }

    @Post()
    @RequirePermission('organizations.branches.manage')
    @ApiOperation({
        summary: 'Create a branch',
        description: [
            'Creates a branch, optionally under a parent branch. Branches organize members, teams and data by location or unit, and permissions can be scoped to a branch or a branch with its sub-branches.',
            '',
            'An organization has at most one headquarters: creating a branch with `is_headquarters: true` removes the flag from the current one.',
            '',
            'Errors: `404` `parent_branch_not_found` when the parent does not exist or is archived; `409` `branch_code_taken` when another branch uses the same `code`. Records the `branch.created` audit event.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateBranchDto) {
        return this.branches.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('organizations.branches.manage')
    @ApiParam({ name: 'id', description: 'ID of the branch (UUID).' })
    @ApiOperation({
        summary: 'Update a branch',
        description: [
            'Updates the fields you send. Changing `parent_branch_id` moves the branch with all its sub-branches (their `path` and `depth` are recalculated); send `null` to make it a top-level branch. Setting `is_headquarters: true` moves the headquarters flag to this branch.',
            '',
            '**Errors.** `400` `headquarters_required` when you unset `is_headquarters` on the headquarters (mark another branch instead); `400` `branch_cycle` when the new parent is the branch itself or one of its descendants; `404` `parent_branch_not_found`; `409` `branch_code_taken`. Records the `branch.updated` audit event with before and after values.',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBranchDto) {
        return this.branches.update(ctx, id, dto);
    }

    @Post(':id/archive')
    @HttpCode(200)
    @RequirePermission('organizations.branches.manage')
    @ApiParam({ name: 'id', description: 'ID of the branch (UUID).' })
    @ApiOperation({
        summary: 'Archive a branch',
        description: 'Archives a branch: sets `archived_at` and status `ARCHIVED`, and hides it from the default branch list. Archived branches are kept and can be restored. Errors: `400` `headquarters_archive` for the headquarters; `409` `branch_has_children` while it still has active child branches (move or archive them first). Records the `branch.archived` audit event.',
    })
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.branches.archive(ctx, id);
    }

    @Post(':id/restore')
    @HttpCode(200)
    @RequirePermission('organizations.branches.manage')
    @ApiParam({ name: 'id', description: 'ID of the branch (UUID).' })
    @ApiOperation({
        summary: 'Restore an archived branch',
        description: 'Brings an archived branch back with status `ACTIVE`. Answers `404` `branch_not_found` when the branch does not exist or is not archived. Records the `branch.restored` audit event.',
    })
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.branches.restore(ctx, id);
    }
}
