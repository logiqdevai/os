import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { P } from '../common/people.utils';
import {
    SkillsService,
} from './skills.service';
import { SkillQuery, SkillQuerySchema, SkillSearch, SkillSearchSchema, CertificationDto, EmployeeSkillDto, SkillDto, UpdateEmployeeSkillDto, UpdateSkillDto } from './dto/skills.dto';
import { EMPLOYEE_ID } from '../common/people.params';

const uuid = new ParseUUIDPipe();
const SKILL_ID = { name: 'id', description: 'ID of the skill in the catalogue (UUID).' };
const EMPLOYEE_SKILL_ID = { name: 'id', description: 'ID of the employee skill row, as returned by the employee\'s skills (UUID). Not the catalogue skill ID.' };

@ApiTags('People · Skills')
@ApiBearerAuth()
@Controller('people')
@UseGuards(JwtGuard, PermissionsGuard)
export class SkillsController {
    constructor(private readonly skills: SkillsService) { }

    @Get('skills')
    @RequireAnyPermission(P.skillsRead, P.profileOwn)
    @ApiOperation({
        summary: 'List skills',
        description: 'Returns the organization\'s skill catalogue, paginated and sorted by name. Each skill includes its parent skill and `_count.employees` (employees who are not archived holding it). Filter by `category`; `search` matches the name. Archived skills are excluded unless `archived=true`, which returns only archived ones.',
    })
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(SkillQuerySchema)) query: SkillQuery) {
        return this.skills.list(ctx, query);
    }

    @Get('skills/search')
    @RequirePermission(P.skillsRead)
    @ApiOperation({
        summary: 'Find people by skills',
        description: [
            'Searches non-archived, non-terminated employees across the whole organization by skill, for staffing. Pass `skill_ids` with `match=all` (every skill, default) or `match=any` (at least one), and optionally `min_proficiency` (that level or higher on each matched skill). `search` matches preferred name, job title and the user\'s name.',
            '',
            'Each result has `name`, `photo_url`, job title, department, `availability_status`, all skills (primary first) and certifications, and `matched`: the requested skills the person holds with their proficiency. Paginated, sorted by preferred name.',
        ].join('\n'),
    })
    search(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(SkillSearchSchema)) query: SkillSearch) {
        return this.skills.search(ctx, query);
    }

    @ApiOperation({
        summary: 'Create a skill',
        description: 'Adds a skill to the organization\'s catalogue, optionally under a parent skill. A URL-friendly slug is derived from the name and must be unique: `409` `skill_exists` when a skill with the same slug exists (including archived ones). Records an audit event and publishes `employees.skill.created`.',
    })
    @Post('skills')
    @RequirePermission(P.skillsManage)
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: SkillDto) {
        return this.skills.create(ctx, dto);
    }

    @ApiOperation({
        summary: 'Update a skill',
        description: 'Updates a catalogue skill; omitted fields stay unchanged. Renaming it also changes its slug. Records an audit event. Errors: `404` `skill_not_found`; `409` `skill_exists` when the new name clashes with another skill.',
    })
    @ApiParam(SKILL_ID)
    @Patch('skills/:id')
    @RequirePermission(P.skillsManage)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: UpdateSkillDto) {
        return this.skills.update(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Archive a skill',
        description: 'Archives a catalogue skill so it drops out of the default skill list. Employees who hold it keep it. Restore it at any time. Records an audit event.',
    })
    @ApiParam(SKILL_ID)
    @Post('skills/:id/archive')
    @RequirePermission(P.skillsManage)
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.skills.archive(ctx, id, true);
    }

    @ApiOperation({
        summary: 'Restore a skill',
        description: 'Brings an archived skill back into the catalogue. Records an audit event. Answers `404` `skill_not_found`.',
    })
    @ApiParam(SKILL_ID)
    @Post('skills/:id/restore')
    @RequirePermission(P.skillsManage)
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.skills.archive(ctx, id, false);
    }

    @ApiOperation({
        summary: "List an employee's skills",
        description: 'Returns `{ skills, certifications }` for an employee: skill rows with the catalogue skill, proficiency, years of experience, primary flag and verification (primary and highest proficiency first), and certifications with their linked skill (newest issue date first). You can read your own; other people\'s need `employees.skills.read` with the employee in scope.',
    })
    @ApiParam(EMPLOYEE_ID)
    @Get('employees/:id/skills')
    @RequireAnyPermission(P.skillsRead, P.profileOwn)
    employeeSkills(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.skills.employeeSkills(ctx, id);
    }

    @ApiOperation({
        summary: 'Add or update an employee skill',
        description: [
            'Sets a catalogue skill on an employee with proficiency, years of experience, last use and notes. There is one row per employee and skill: sending a skill the employee already has updates it.',
            '',
            'Employees can declare their own skills with `employees.profile.update_own`; a self edit clears any verification, so the skill shows as unverified until someone verifies it. Others need `employees.skills.manage` with the employee in scope.',
            '',
            'Records an audit event and publishes `employees.skill.assigned`. Errors: `404` `skill_not_found` or `employee_not_found`.',
        ].join('\n'),
    })
    @ApiParam(EMPLOYEE_ID)
    @Post('employees/:id/skills')
    @RequireAnyPermission(P.skillsManage, P.profileOwn)
    assign(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: EmployeeSkillDto) {
        return this.skills.assign(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Update an employee skill',
        description: 'Updates proficiency, experience, primary flag, last use or notes of an employee skill row; `skill_id` cannot be changed and is ignored. Same access rules as adding one, and editing your own skill clears its verification. Records an audit event. Answers `404` `employee_skill_not_found` or `employee_not_found`.',
    })
    @ApiParam(EMPLOYEE_SKILL_ID)
    @Patch('employee-skills/:id')
    @RequireAnyPermission(P.skillsManage, P.profileOwn)
    updateEmployeeSkill(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: UpdateEmployeeSkillDto) {
        return this.skills.updateEmployeeSkill(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Remove an employee skill',
        description: 'Permanently removes a skill from an employee (it does not go to the trash). Same access rules as adding one. Returns `{ success: true }` and records an audit event. Answers `404` `employee_skill_not_found` or `employee_not_found`.',
    })
    @ApiParam(EMPLOYEE_SKILL_ID)
    @Delete('employee-skills/:id')
    @RequireAnyPermission(P.skillsManage, P.profileOwn)
    removeEmployeeSkill(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.skills.removeEmployeeSkill(ctx, id);
    }

    @ApiOperation({
        summary: 'Verify an employee skill',
        description: 'Marks an employee\'s skill as verified by you, with a timestamp, for an employee in your `employees.skills.manage` scope. The verification is cleared again when the employee edits the skill. Records an audit event. Errors: `409` `self_verification` for your own skill; `404` `employee_skill_not_found` or `employee_not_found`.',
    })
    @ApiParam(EMPLOYEE_SKILL_ID)
    @Post('employee-skills/:id/verify')
    @RequirePermission(P.skillsManage)
    verify(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.skills.verify(ctx, id);
    }

    @ApiOperation({
        summary: 'Add a certification',
        description: 'Adds a certification to an employee, optionally linked to a catalogue skill, with issuer, credential ID and URL, and issue and expiry dates. Employees can add their own with `employees.profile.update_own`; others need `employees.skills.manage` with the employee in scope. Records an audit event. Errors: `404` `skill_not_found` or `employee_not_found`.',
    })
    @ApiParam(EMPLOYEE_ID)
    @Post('employees/:id/certifications')
    @RequireAnyPermission(P.skillsManage, P.profileOwn)
    addCertification(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: CertificationDto) {
        return this.skills.addCertification(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Delete a certification',
        description: 'Moves a certification to the People trash, where it can be restored until the retention period ends. Same access rules as adding one. Returns `{ id, trashed: true, purge_at }`. Answers `404` `certification_not_found` or `employee_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the certification (UUID).' })
    @Delete('certifications/:id')
    @RequireAnyPermission(P.skillsManage, P.profileOwn)
    removeCertification(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.skills.removeCertification(ctx, id);
    }
}
