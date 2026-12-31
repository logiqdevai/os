import { Body, Controller, Delete, Get, Header, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiProduces, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequireOrgMember, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { P } from '../common/people.utils';
import { EmployeesService } from './employees.service';
import { EmployeeRecordsService } from './employee-records.service';
import {
    ChangePositionDto, CreateEmployeeDto, DecideChangeRequestDto, SetAvailabilityDto, StartOffboardingDto, UpdateEmployeeDto, UpdateOwnProfileDto,
} from './dto/employee.dto';
import {
    ChangeRequestQuery, ChangeRequestQuerySchema, DirectoryQuery, DirectoryQuerySchema, EmployeeQuery, EmployeeQuerySchema,
} from './dto/employee-query.schema';
import {
    CompensationDto, EmergencyContactDto, EmployeeDocumentDto, EquipmentDto, HrNoteDto, LanguageDto, UpdateEmergencyContactDto, UpdateEmployeeDocumentDto,
    UpdateEquipmentDto, UpdateHrNoteDto, WorkScheduleDto,
} from './dto/employee-records.dto';

type Id = string;
const uuid = new ParseUUIDPipe();

const EMPLOYEE_ID = { name: 'id', description: 'ID of the employee (UUID).' };

@ApiTags('People · Employees')
@ApiBearerAuth()
@Controller('people')
@UseGuards(JwtGuard, PermissionsGuard)
export class EmployeesController {
    constructor(private readonly employees: EmployeesService, private readonly records: EmployeeRecordsService) { }

    // ------------------------------------------------------------ lists

    @Get('employees')
    @RequirePermission(P.read)
    @ApiOperation({
        summary: 'List employees',
        description: [
            'Returns a paginated list of HR employee records, sorted by `employee_number` by default (also sortable by `job_title`, `hire_date`, `created_at` and `employment_status`).',
            '',
            '**Scope.** You see the employees your `employees.employees.read` scope reaches: the whole organization, or employees whose primary branch, department or team membership falls inside your branch/team scope.',
            '',
            '**Filters.** `status` (comma-separated), `employment_type`, `department_team_id`, `branch_id` (primary branch), `manager_employee_id`, `availability`, `work_location`, and `skill_id` with optional `min_proficiency` (that level or higher). Archived employees are excluded unless `archived=true`, which returns only archived ones. `search` matches employee number, names, job title, work email and the linked user\'s email and name.',
            '',
            '**Field-level access.** Personal data (legal names, date of birth, IDs, bank details, personal contact, address) is removed unless you hold `employees.personal_data.read` or the row is your own; each row lists removed properties in `restricted_fields`. Rows include `name`, `photo_url`, department, primary branch and manager.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(EmployeeQuerySchema)) query: EmployeeQuery) {
        return this.employees.findAll(ctx, query);
    }

    @Get('employees/export')
    @RequirePermission(P.export)
    @Header('content-type', 'text/csv; charset=utf-8')
    @Header('content-disposition', 'attachment; filename="employees.csv"')
    @ApiProduces('text/csv')
    @ApiOperation({
        summary: 'Export employees as CSV',
        description: [
            'Downloads the employee list as a CSV file (`employees.csv`) with the columns `employee_number`, `name`, `email`, `job_title`, `department`, `branch`, `manager`, `status`, `type`, `location` and `hire_date`.',
            '',
            'Accepts the same filters and scope rules as the employee list. The export holds every matching employee. Every export records an `employee.exported` audit event with the row count and the filter used.',
        ].join('\n'),
    })
    exportCsv(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(EmployeeQuerySchema)) query: EmployeeQuery) {
        return this.employees.exportCsv(ctx, query);
    }

    @Get('employees/candidates')
    @RequirePermission(P.create)
    @ApiQuery({ name: 'search', required: false, description: 'Matches the member\'s email, first name, last name or display name (case-insensitive).', schema: { type: 'string' } })
    @ApiOperation({
        summary: 'List members without an employee record',
        description: [
            'Returns up to 50 active or invited organization members who do not have an employee record yet, oldest first. Use it to pick the `membership_id` when creating an employee.',
            '',
            'Each row includes the membership status, its job title, default branch and team, and the user (email, names, phone, photo key), so you can prefill the new record.',
        ].join('\n'),
    })
    candidates(@CurrentOrg() ctx: OrgContext, @Query('search') search?: string) {
        return this.employees.candidates(ctx, search);
    }

    @Get('directory')
    @RequirePermission(P.directoryRead)
    @ApiOperation({
        summary: 'List the company directory',
        description: [
            'Returns a paginated company directory: one card per employee who is not archived, not terminated and has `directory_visible` on, sorted by preferred name. Unlike the HR list it is not limited by scope, and it shows only directory fields.',
            '',
            'Each card has `id`, `name`, `photo_url`, department, primary branch, `manager_employee_id`, up to four primary skills and `is_me`, plus the directory fields enabled in HR settings (`directory_visible_fields`; by default job title, work email, work phone, timezone, bio, availability and work location).',
            '',
            'Filter by `department_team_id`, `branch_id`, `skill_id` or `availability`; `search` matches number, names, job title and emails.',
        ].join('\n'),
    })
    directory(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(DirectoryQuerySchema)) query: DirectoryQuery) {
        return this.employees.directory(ctx, query);
    }

    @Get('org-chart')
    @RequirePermission(P.directoryRead)
    @ApiOperation({
        summary: 'Get the org chart',
        description: [
            'Returns every non-archived, non-terminated employee as a flat list of org chart nodes, ordered by employee number. Build the tree yourself from `manager_employee_id` (null for the top of a reporting line).',
            '',
            'Each node has `id`, `name`, `job_title`, `employee_number`, `membership_id`, `availability_status`, `employment_status` (useful to flag people who are offboarding), department, primary branch, `photo_url` and `is_me`. The response is not paginated.',
        ].join('\n'),
    })
    orgChart(@CurrentOrg() ctx: OrgContext) {
        return this.employees.orgChart(ctx);
    }

    // ------------------------------------------------------------ self-service

    @Get('me')
    @RequireOrgMember()
    @ApiOperation({
        summary: 'Get my employee record',
        description: [
            'Returns your own employee profile, in the same shape as Get an employee. Your own personal data, emergency contacts, equipment and the documents shared with you are always included; compensation and HR notes still need their read permissions.',
            '',
            'Answers `404` with code `employee_record_missing` when you have no employee record in this organization (for example as a service account).',
        ].join('\n'),
    })
    me(@CurrentOrg() ctx: OrgContext) {
        return this.employees.me(ctx);
    }

    @Patch('me')
    @RequirePermission(P.profileOwn)
    @ApiOperation({
        summary: 'Update my profile',
        description: [
            'Changes fields on your own employee record. Only the fields allowed for self-service in HR settings (`self_service_editable_fields`, or a default list of contact, bio, expertise, bank and similar fields) can be sent.',
            '',
            '- When HR settings require approval (`profile_changes_require_approval`), nothing changes yet: a pending change request is created with the old and new values and your `employee_note`, and the response is `{ applied: false, change_request }`. HR then approves or rejects it.',
            '- Otherwise the change is applied at once and the response is `{ applied: true, employee }`.',
            '',
            'Both paths record an audit event and publish an event (`employees.change_request.submitted` or `employees.employee.updated`).',
            '',
            '**Errors.** `403` `self_service_field_not_allowed` (with `fields`) when a field is not editable; `400` `no_changes` when the body has no fields; `404` `employee_record_missing` when you have no employee record.',
        ].join('\n'),
    })
    updateMe(@CurrentOrg() ctx: OrgContext, @Body() dto: UpdateOwnProfileDto) {
        return this.employees.updateOwn(ctx, dto);
    }

    @ApiOperation({
        summary: 'Cancel my profile change request',
        description: 'Withdraws one of your own pending profile change requests; its status becomes `CANCELLED` and an audit event is recorded. Answers `404` `change_request_not_found` when the request is not yours, and `409` `change_request_decided` when it is no longer pending.',
    })
    @ApiParam({ name: 'id', description: 'ID of the profile change request (UUID).' })
    @Post('me/change-requests/:id/cancel')
    @RequirePermission(P.profileOwn)
    cancelOwnChangeRequest(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.employees.cancelOwnChangeRequest(ctx, id);
    }

    @Post('me/hr-notes/:id/acknowledge')
    @RequireOrgMember()
    @ApiParam({ name: 'id', description: 'ID of the HR note (UUID).' })
    @ApiOperation({
        summary: 'Acknowledge an HR note',
        description: 'Confirms that you have read an HR note about you that is visible to you (`EMPLOYEE_VISIBLE`), such as a formal warning. Sets `acknowledged_at` and records an audit event. Answers `404` when the note is not yours or not visible to you, and `409` `already_acknowledged` when you have acknowledged it before.',
    })
    acknowledge(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.records.acknowledgeNote(ctx, id);
    }

    @Get('change-requests')
    @RequireAnyPermission(P.update, P.profileOwn)
    @ApiOperation({
        summary: 'List profile change requests',
        description: [
            'Returns a paginated list of self-service profile change requests, newest first. Filter by `status` and `employee_id`.',
            '',
            '**Scope.** With `employees.employees.update` you see the requests of every employee in that scope; without it you see only your own.',
            '',
            'Each request includes `changes` (per field, the `from` and `to` values), `is_mine` and the employee with `name`. Values of personal-data fields are masked (`masked: true`, values `null`) unless you hold `employees.personal_data.read` or the request is yours; the field names are always shown.',
        ].join('\n'),
    })
    changeRequests(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ChangeRequestQuerySchema)) query: ChangeRequestQuery) {
        return this.employees.listChangeRequests(ctx, query);
    }

    @ApiOperation({
        summary: 'Approve a profile change request',
        description: [
            'Approves a pending profile change request and writes the requested values onto the employee record in the same transaction. The request becomes `APPROVED` with you as the decider and your optional `decision_note`.',
            '',
            'Records an audit event and publishes `employees.change_request.approved`.',
            '',
            '**Errors.** `404` `change_request_not_found`, or `employee_not_found` when the employee is outside your scope; `409` `change_request_decided` when it is not pending; `403` `self_decision` when it is your own request.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the profile change request (UUID).' })
    @Post('change-requests/:id/approve')
    @RequirePermission(P.update)
    approveChange(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: DecideChangeRequestDto) {
        return this.employees.decideChangeRequest(ctx, id, true, dto);
    }

    @ApiOperation({
        summary: 'Reject a profile change request',
        description: [
            'Rejects a pending profile change request without changing the employee record. The request becomes `REJECTED` with you as the decider and your optional `decision_note`.',
            '',
            'Records an audit event and publishes `employees.change_request.rejected`. Same errors as approving: `404` `change_request_not_found`, `409` `change_request_decided`, `403` `self_decision`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the profile change request (UUID).' })
    @Post('change-requests/:id/reject')
    @RequirePermission(P.update)
    rejectChange(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: DecideChangeRequestDto) {
        return this.employees.decideChangeRequest(ctx, id, false, dto);
    }

    // ------------------------------------------------------------ employee record

    @Get('employees/:id')
    @RequireAnyPermission(P.read, P.directoryRead)
    @ApiParam(EMPLOYEE_ID)
    @ApiOperation({
        summary: 'Get an employee',
        description: [
            'Returns the full HR profile of an employee: the record with `name` and `photo_url`, department, primary branch, manager, direct reports, position history, languages and the current work schedule.',
            '',
            'Sensitive sections are included only when you may see them: emergency contacts and personal data (`employees.personal_data.read` or your own record), `compensations` (`employees.compensation.read`), `documents` (`employees.documents.read`; on your own record only the ones visible to you), `hr_notes` (`employees.hr_notes.read`) and `equipment` (`employees.equipment.read` or your own record). `restricted_fields` lists what was removed and `is_me` tells whether it is your own record.',
            '',
            'Reading another person\'s personal data records an `employee.sensitive_field_read` audit event. Answers `404` `employee_not_found` when the employee is outside your `employees.employees.read` scope (directory-only access is not enough for other people\'s records).',
        ].join('\n'),
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.employees.findOne(ctx, id);
    }

    @Post('employees')
    @RequirePermission(P.create)
    @ApiOperation({
        summary: 'Create an employee',
        description: [
            'Creates the HR record for a person. Each member has at most one employee record. Either link an existing member with `membership_id`, or pass `new_hire` (email, first and last name) to create an invited member for someone who has not joined yet; send the invitation separately from member management.',
            '',
            '`employee_number` is allocated from the organization\'s numbering sequence (`EMP-0001`, …) when omitted. A first position history entry (reason `HIRE`) is opened from `hire_date` or today, and the job title is copied to the membership. When `employment_status` is `ONBOARDING`, matching onboarding checklists start automatically.',
            '',
            'Setting personal data fields needs `employees.personal_data.manage`. Records an `employee.created` audit event and publishes `employees.employee.created`. Returns the full profile.',
            '',
            '**Errors.** `400` `employee_member_required` when neither `membership_id` nor `new_hire` is given; `403` `personal_data_forbidden`; `404` `membership_not_found`, `department_not_found`, `branch_not_found` or `manager_not_found`; `409` `employee_exists`, `employee_in_trash`, `employee_number_in_trash` or `employee_conflict` (number or member already used).',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateEmployeeDto) {
        return this.employees.create(ctx, dto);
    }

    @ApiOperation({
        summary: 'Update an employee',
        description: [
            'Updates fields on an employee record; omitted fields stay unchanged. Changing `job_title` also updates the membership\'s job title, and changing `employment_status` resets `employment_status_since` and publishes `employees.employee.status_changed`. For an effective-dated change of job, manager or department with history, use Change an employee\'s position instead.',
            '',
            'Setting personal data fields needs `employees.personal_data.manage`. Records an `employee.updated` audit event (personal values masked) and publishes `employees.employee.updated`. Returns the full profile.',
            '',
            '**Errors.** `403` `personal_data_forbidden`; `404` `employee_not_found` (outside your scope) or a missing department, branch or manager; `409` `reporting_cycle` when the new manager would create a loop, `employee_number_in_trash` or `employee_conflict`.',
        ].join('\n'),
    })
    @ApiParam(EMPLOYEE_ID)
    @Patch('employees/:id')
    @RequirePermission(P.update)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: UpdateEmployeeDto) {
        return this.employees.update(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Archive an employee',
        description: 'Sets `archived_at` on the employee. Archived employees disappear from the default employee list, the directory and the org chart but keep all their data; list them with `archived=true` and bring them back with Restore an employee. Records an audit event and publishes `employees.employee.archived`.',
    })
    @ApiParam(EMPLOYEE_ID)
    @Post('employees/:id/archive')
    @RequirePermission(P.archive)
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.employees.archive(ctx, id);
    }

    @ApiOperation({
        summary: 'Restore an archived employee',
        description: 'Clears `archived_at` so the employee shows again in the employee list, directory and org chart. Records an audit event and publishes `employees.employee.restored`. To bring back an employee from the trash, use the People trash instead.',
    })
    @ApiParam(EMPLOYEE_ID)
    @Post('employees/:id/restore')
    @RequirePermission(P.archive)
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.employees.restore(ctx, id);
    }

    @ApiOperation({
        summary: 'Delete an employee',
        description: [
            'Moves the employee to the People trash. While trashed, the employee and their leave, attendance and reviews are hidden everywhere; the record can be restored from the trash until the retention period ends, after which it is deleted permanently with everything it owns.',
            '',
            'Returns `{ id, trashed: true, purge_at }`. Records an `employee.trashed` audit event and publishes the matching event.',
        ].join('\n'),
    })
    @ApiParam(EMPLOYEE_ID)
    @Delete('employees/:id')
    @RequirePermission(P.delete)
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.employees.remove(ctx, id);
    }

    @Post('employees/:id/position')
    @RequirePermission(P.update)
    @ApiParam(EMPLOYEE_ID)
    @ApiOperation({
        summary: "Change an employee's position",
        description: [
            'Records an effective-dated position change: job title, position, role, seniority, employment type, department, branch and manager. The open position history entry is closed the day before `effective_from` and a new one is opened; omitted fields carry over from the current record. Pass `manager_employee_id: null` to remove the manager.',
            '',
            'When `effective_from` is today or earlier, the employee record (and the membership job title) is updated at once; a future date only adds the history entry.',
            '',
            'Records an `employee.position_changed` audit event, publishes `employees.employee.position_changed` and returns the new position entry. Errors: `404` for a missing department, branch or manager; `409` `reporting_cycle`.',
        ].join('\n'),
    })
    changePosition(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: ChangePositionDto) {
        return this.employees.changePosition(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Complete onboarding',
        description: 'Moves an employee from `ONBOARDING` to `ACTIVE`, sets `onboarding_completed_at` and resets `employment_status_since`. Records an audit event and publishes `employees.employee.onboarding_completed`. Answers `409` `employee_not_onboarding` when the employee is in any other status.',
    })
    @ApiParam(EMPLOYEE_ID)
    @Post('employees/:id/onboarding/complete')
    @RequirePermission(P.update)
    completeOnboarding(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.employees.completeOnboarding(ctx, id);
    }

    @ApiOperation({
        summary: 'Start offboarding',
        description: [
            'Puts the employee into `OFFBOARDING` and stores the `termination_date`, `termination_kind`, optional `termination_reason` and `rehire_eligible`. Matching offboarding checklists start automatically. The employee stays active in the system until you complete offboarding.',
            '',
            'Records an audit event and publishes `employees.employee.offboarding_started`.',
            '',
            '**Errors.** `409` `employee_terminated` when the employee is already terminated; `400` `termination_reason_required` when the termination date is in the past and no reason is given.',
        ].join('\n'),
    })
    @ApiParam(EMPLOYEE_ID)
    @Post('employees/:id/offboarding')
    @RequirePermission(P.offboard)
    startOffboarding(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: StartOffboardingDto) {
        return this.employees.startOffboarding(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Complete offboarding',
        description: [
            'Terminates an employee who is offboarding, in one transaction:',
            '',
            '- the open position and compensation records end on the termination date (or today when none was set);',
            '- every draft and pending leave request is cancelled and the days it held as pending on the balance are released;',
            '- approved leave starting after that date is cancelled: its days go back to the balance (a `REVERSAL` transaction) and its availability entries are removed;',
            '- the status becomes `TERMINATED`, the employee is hidden from the directory and `offboarding_completed_at` is set.',
            '',
            'The response is the updated employee plus `open_equipment`, the number of assigned items not yet returned, so you can follow up, and `cancelled_leave_requests`. Records an audit event and publishes `employees.employee.terminated`. Answers `409` `employee_not_offboarding` when offboarding was not started.',
        ].join('\n'),
    })
    @ApiParam(EMPLOYEE_ID)
    @Post('employees/:id/offboarding/complete')
    @RequirePermission(P.offboard)
    completeOffboarding(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.employees.completeOffboarding(ctx, id);
    }

    @ApiOperation({
        summary: "Set an employee's availability",
        description: [
            'Sets an availability status (for example available, busy or away) with an optional note. You can set your own availability with `employees.profile.update_own`; setting someone else\'s needs `employees.availability.manage` with that employee in scope.',
            '',
            '- Without `starts_at`/`ends_at` the status applies now.',
            '- With both, an availability entry is stored for that range (`all_day` defaults to `true`); the current status changes only if the range covers the present moment.',
            '',
            'Returns `{ entry, availability_status }`. Records an audit event and publishes `employees.availability.changed`. Errors: `400` `invalid_range` when the end is before the start; `403` `forbidden`; `404` `employee_not_found`.',
        ].join('\n'),
    })
    @ApiParam(EMPLOYEE_ID)
    @Post('employees/:id/availability')
    @RequireAnyPermission(P.availability, P.profileOwn)
    setAvailability(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: SetAvailabilityDto) {
        return this.employees.setAvailability(ctx, id, dto);
    }

    // ------------------------------------------------------------ sub-records

    @ApiOperation({
        summary: "List an employee's emergency contacts",
        description: 'Returns the emergency contacts of an employee, primary contact first. Emergency contacts are personal data: you can read your own, and other people\'s when they are in your `employees.personal_data.read` scope; otherwise the API answers `404` `employee_not_found`.',
    })
    @ApiParam(EMPLOYEE_ID)
    @Get('employees/:id/emergency-contacts')
    @RequireAnyPermission(P.personalRead, P.profileOwn)
    listContacts(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.records.listContacts(ctx, id);
    }

    @ApiOperation({
        summary: 'Add an emergency contact',
        description: 'Adds an emergency contact to an employee. Employees can add their own with `employees.profile.update_own`; others need `employees.personal_data.manage` with the employee in scope. Setting `is_primary: true` clears the flag on the employee\'s other contacts. Records an audit event.',
    })
    @ApiParam(EMPLOYEE_ID)
    @Post('employees/:id/emergency-contacts')
    @RequireAnyPermission(P.personalManage, P.profileOwn)
    addContact(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: EmergencyContactDto) {
        return this.records.addContact(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Update an emergency contact',
        description: 'Updates an emergency contact; omitted fields stay unchanged. Same access rules as adding one. Setting `is_primary: true` clears the flag on the other contacts. Answers `404` `not_found` when the contact does not belong to the employee. Records an audit event.',
    })
    @ApiParam(EMPLOYEE_ID)
    @ApiParam({ name: 'contactId', description: 'ID of the emergency contact (UUID).' })
    @Patch('employees/:id/emergency-contacts/:contactId')
    @RequireAnyPermission(P.personalManage, P.profileOwn)
    updateContact(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Param('contactId', uuid) contactId: Id, @Body() dto: UpdateEmergencyContactDto) {
        return this.records.updateContact(ctx, id, contactId, dto);
    }

    @ApiOperation({
        summary: 'Delete an emergency contact',
        description: 'Moves an emergency contact to the People trash, where it can be restored until the retention period ends. Same access rules as adding one. Returns `{ id, trashed: true, purge_at }`.',
    })
    @ApiParam(EMPLOYEE_ID)
    @ApiParam({ name: 'contactId', description: 'ID of the emergency contact (UUID).' })
    @Delete('employees/:id/emergency-contacts/:contactId')
    @RequireAnyPermission(P.personalManage, P.profileOwn)
    removeContact(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Param('contactId', uuid) contactId: Id) {
        return this.records.removeContact(ctx, id, contactId);
    }

    @ApiOperation({
        summary: 'Add or update a language',
        description: 'Sets a language on an employee profile with its proficiency. There is one row per language: sending a language the employee already has updates it, and a language in the trash is brought back. Employees can edit their own languages with `employees.profile.update_own`; others need `employees.employees.update` with the employee in scope. Records an audit event.',
    })
    @ApiParam(EMPLOYEE_ID)
    @Post('employees/:id/languages')
    @RequireAnyPermission(P.update, P.profileOwn)
    addLanguage(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: LanguageDto) {
        return this.records.addLanguage(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Delete a language',
        description: 'Moves a language of an employee to the People trash, where it can be restored until the retention period ends. Same access rules as adding a language. Returns `{ id, trashed: true, purge_at }`.',
    })
    @ApiParam(EMPLOYEE_ID)
    @ApiParam({ name: 'languageId', description: 'ID of the employee language row (UUID).' })
    @Delete('employees/:id/languages/:languageId')
    @RequireAnyPermission(P.update, P.profileOwn)
    removeLanguage(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Param('languageId', uuid) languageId: Id) {
        return this.records.removeLanguage(ctx, id, languageId);
    }

    @Get('employees/:id/compensation')
    @RequirePermission(P.compRead)
    @ApiParam(EMPLOYEE_ID)
    @ApiOperation({
        summary: 'List compensation history',
        description: 'Returns every compensation record of an employee, newest `effective_from` first, each with its components (allowances, bonuses, employer costs). The employee must be in your `employees.compensation.read` scope. Every read records an `employee.sensitive_field_read` audit event.',
    })
    listCompensation(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.records.listCompensation(ctx, id);
    }

    @ApiOperation({
        summary: 'Add a compensation record',
        description: [
            'Adds an effective-dated compensation record. The currently open record that started earlier is closed the day before `effective_from`.',
            '',
            '**Derived values.** The monthly base is `base_amount` for monthly salaries and `base_amount × contracted_weekly_hours (default 40) × 52 / 12` for hourly pay. When `employer_cost_monthly` is omitted it is the sum of components not paid to the employee (fixed `amount` or `percent_of_base` of the monthly base). `total_cost_monthly` is base plus employer cost, and `cost_rate_hourly`, when omitted, is that total divided by the monthly contracted hours.',
            '',
            'The record is marked approved by you. Records an audit event, publishes `employees.compensation.changed` and returns the record with its components.',
        ].join('\n'),
    })
    @ApiParam(EMPLOYEE_ID)
    @Post('employees/:id/compensation')
    @RequirePermission(P.compManage)
    addCompensation(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: CompensationDto) {
        return this.records.addCompensation(ctx, id, dto);
    }

    @ApiOperation({
        summary: "List an employee's equipment",
        description: 'Returns the equipment assigned to an employee: items not yet returned first, then by assignment date, newest first. You can always list your own equipment; other people\'s needs `employees.equipment.read` with the employee in scope.',
    })
    @ApiParam(EMPLOYEE_ID)
    @Get('employees/:id/equipment')
    @RequireAnyPermission(P.equipmentRead, P.directoryRead)
    listEquipment(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.records.listEquipment(ctx, id);
    }

    @ApiOperation({
        summary: 'Assign equipment',
        description: 'Records an equipment item (laptop, phone, access card, …) assigned to an employee, with serial number, assignment date, expected return date and condition. Records an `employee.equipment_assigned` audit event and publishes `employees.equipment.assigned`.',
    })
    @ApiParam(EMPLOYEE_ID)
    @Post('employees/:id/equipment')
    @RequirePermission(P.equipmentManage)
    addEquipment(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: EquipmentDto) {
        return this.records.addEquipment(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Update an equipment item',
        description: 'Updates an assigned equipment item; omitted fields stay unchanged. Set `returned_on` to mark the item returned, which records an `employee.equipment_returned` audit event (other changes record `employee.equipment_updated`). Answers `404` `not_found` when the item does not belong to the employee.',
    })
    @ApiParam(EMPLOYEE_ID)
    @ApiParam({ name: 'equipmentId', description: 'ID of the equipment item (UUID).' })
    @Patch('employees/:id/equipment/:equipmentId')
    @RequirePermission(P.equipmentManage)
    updateEquipment(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Param('equipmentId', uuid) equipmentId: Id, @Body() dto: UpdateEquipmentDto) {
        return this.records.updateEquipment(ctx, id, equipmentId, dto);
    }

    @ApiOperation({
        summary: "List an employee's HR documents",
        description: 'Returns the HR documents of an employee (contracts, IDs, certificates, …), newest first, with status, validity dates and the linked file. With `employees.documents.read` (employee in scope) you see all of them; on your own record without that permission you see only documents marked `employee_visible` and not `is_confidential`.',
    })
    @ApiParam(EMPLOYEE_ID)
    @Get('employees/:id/documents')
    @RequireAnyPermission(P.docsRead, P.directoryRead)
    listDocuments(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.records.listDocuments(ctx, id);
    }

    @ApiOperation({
        summary: 'Add or request an HR document',
        description: [
            'Adds an HR document to an employee, or requests one from them.',
            '',
            '- With `document_id` (a file already stored in Documents) the status defaults to `UPLOADED` and you are recorded as the uploader.',
            '- Without it the status defaults to `REQUESTED`; use `due_date` to set a deadline.',
            '',
            'Records an audit event and publishes `employees.document.added` or `employees.document.requested`.',
        ].join('\n'),
    })
    @ApiParam(EMPLOYEE_ID)
    @Post('employees/:id/documents')
    @RequirePermission(P.docsManage)
    addDocument(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: EmployeeDocumentDto) {
        return this.records.addDocument(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Update an HR document',
        description: 'Updates an HR document; omitted fields stay unchanged. Moving it to `VERIFIED` records you as the verifier with a timestamp; moving it to `UPLOADED` for the first time records you as the uploader. Use `rejection_reason` when rejecting. Records an audit event with the previous status. Answers `404` `not_found` when the document does not belong to the employee.',
    })
    @ApiParam(EMPLOYEE_ID)
    @ApiParam({ name: 'documentId', description: 'ID of the employee document (UUID).' })
    @Patch('employees/:id/documents/:documentId')
    @RequirePermission(P.docsManage)
    updateDocument(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Param('documentId', uuid) documentId: Id, @Body() dto: UpdateEmployeeDocumentDto) {
        return this.records.updateDocument(ctx, id, documentId, dto);
    }

    @ApiOperation({
        summary: 'Delete an HR document',
        description: 'Moves an HR document to the People trash, where it can be restored until the retention period ends. The underlying file in Documents is not touched. Returns `{ id, trashed: true, purge_at }`.',
    })
    @ApiParam(EMPLOYEE_ID)
    @ApiParam({ name: 'documentId', description: 'ID of the employee document (UUID).' })
    @Delete('employees/:id/documents/:documentId')
    @RequirePermission(P.docsManage)
    removeDocument(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Param('documentId', uuid) documentId: Id) {
        return this.records.removeDocument(ctx, id, documentId);
    }

    @ApiOperation({
        summary: "List an employee's HR notes",
        description: [
            'Returns the HR notes about an employee, pinned first, then newest first, each with its author.',
            '',
            '**Visibility.** With `employees.hr_notes.read` (employee in scope) you see the notes, except: notes restricted to named members are shown only to those members and the author, and `HR_ONLY` notes are hidden from managers reading through their reporting line unless they hold `employees.hr_notes.manage`. On your own record without the read permission you see only `EMPLOYEE_VISIBLE` notes.',
        ].join('\n'),
    })
    @ApiParam(EMPLOYEE_ID)
    @Get('employees/:id/hr-notes')
    @RequireAnyPermission(P.notesRead, P.directoryRead)
    listNotes(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.records.listNotes(ctx, id);
    }

    @ApiOperation({
        summary: 'Add an HR note',
        description: 'Adds an HR note about an employee (a conversation, praise, warning, …) with category, visibility, severity and the date it happened. You are recorded as the author. When the note is `EMPLOYEE_VISIBLE` and `requires_acknowledgement` is true, `employees.hr_note.acknowledgement_requested` is published so the employee can acknowledge it. Records an audit event.',
    })
    @ApiParam(EMPLOYEE_ID)
    @Post('employees/:id/hr-notes')
    @RequirePermission(P.notesManage)
    addNote(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: HrNoteDto) {
        return this.records.addNote(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Update an HR note',
        description: 'Updates an HR note; omitted fields stay unchanged. The previous title and body are appended to the note\'s `edit_history` with the time and editor, and `edited_at` is set. Records an audit event. Answers `404` `not_found` when the note does not belong to the employee or is in the trash.',
    })
    @ApiParam(EMPLOYEE_ID)
    @ApiParam({ name: 'noteId', description: 'ID of the HR note (UUID).' })
    @Patch('employees/:id/hr-notes/:noteId')
    @RequirePermission(P.notesManage)
    updateNote(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Param('noteId', uuid) noteId: Id, @Body() dto: UpdateHrNoteDto) {
        return this.records.updateNote(ctx, id, noteId, dto);
    }

    @ApiOperation({
        summary: 'Delete an HR note',
        description: 'Moves an HR note to the People trash, where it can be restored until the retention period ends. Returns `{ id, trashed: true, purge_at }`.',
    })
    @ApiParam(EMPLOYEE_ID)
    @ApiParam({ name: 'noteId', description: 'ID of the HR note (UUID).' })
    @Delete('employees/:id/hr-notes/:noteId')
    @RequirePermission(P.notesManage)
    removeNote(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Param('noteId', uuid) noteId: Id) {
        return this.records.removeNote(ctx, id, noteId);
    }

    @ApiOperation({
        summary: "List an employee's work schedules",
        description: 'Returns all work schedules of an employee, newest `effective_from` first, each with its days (weekday, start and end time, break, hours, work location) and `weekly_hours`. You can always read your own; other people\'s need `employees.employees.read` with the employee in scope.',
    })
    @ApiParam(EMPLOYEE_ID)
    @Get('employees/:id/work-schedules')
    @RequireAnyPermission(P.read, P.directoryRead)
    getSchedule(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.records.getSchedule(ctx, id);
    }

    @Put('employees/:id/work-schedule')
    @RequirePermission(P.update)
    @ApiParam(EMPLOYEE_ID)
    @ApiOperation({
        summary: 'Set a work schedule',
        description: [
            'Stores a new effective-dated work schedule. The open schedule that started earlier is closed the day before `effective_from`, and a schedule that starts on the same date is replaced. `weekly_hours` is the sum of the day hours; `schedule_type` defaults to `FIXED` and `work_location` to `OFFICE`.',
            '',
            'When the schedule is already in effect, the employee\'s `weekly_capacity_hours` is updated to the new weekly total. Schedules drive expected hours for leave, attendance and capacity.',
            '',
            'Records an audit event and publishes `employees.schedule.changed`. Answers `409` `duplicate_weekday` when a weekday appears more than once.',
        ].join('\n'),
    })
    setSchedule(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: WorkScheduleDto) {
        return this.records.setSchedule(ctx, id, dto);
    }
}
