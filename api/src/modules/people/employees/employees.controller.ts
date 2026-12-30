import { Body, Controller, Delete, Get, Header, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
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

@ApiTags('People · Employees')
@ApiBearerAuth()
@Controller('people')
@UseGuards(JwtGuard, PermissionsGuard)
export class EmployeesController {
    constructor(private readonly employees: EmployeesService, private readonly records: EmployeeRecordsService) { }

    // ------------------------------------------------------------ lists

    @Get('employees')
    @RequirePermission(P.read)
    @ApiOperation({ summary: 'HR employee list (scoped; personal fields stripped per permission)' })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(EmployeeQuerySchema)) query: EmployeeQuery) {
        return this.employees.findAll(ctx, query);
    }

    @Get('employees/export')
    @RequirePermission(P.export)
    @Header('content-type', 'text/csv; charset=utf-8')
    @Header('content-disposition', 'attachment; filename="employees.csv"')
    @ApiOperation({ summary: 'Export the employee list as CSV (sensitive, audited)' })
    exportCsv(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(EmployeeQuerySchema)) query: EmployeeQuery) {
        return this.employees.exportCsv(ctx, query);
    }

    @Get('employees/candidates')
    @RequirePermission(P.create)
    @ApiOperation({ summary: 'Members without an employee record (Add employee picker)' })
    candidates(@CurrentOrg() ctx: OrgContext, @Query('search') search?: string) {
        return this.employees.candidates(ctx, search);
    }

    @Get('directory')
    @RequirePermission(P.directoryRead)
    @ApiOperation({ summary: 'Company directory (limited fields)' })
    directory(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(DirectoryQuerySchema)) query: DirectoryQuery) {
        return this.employees.directory(ctx, query);
    }

    @Get('org-chart')
    @RequirePermission(P.directoryRead)
    @ApiOperation({ summary: 'Org chart nodes (manager_employee_id tree)' })
    orgChart(@CurrentOrg() ctx: OrgContext) {
        return this.employees.orgChart(ctx);
    }

    // ------------------------------------------------------------ self-service

    @Get('me')
    @RequireOrgMember()
    @ApiOperation({ summary: 'My employee record (404 when I have none)' })
    me(@CurrentOrg() ctx: OrgContext) {
        return this.employees.me(ctx);
    }

    @Patch('me')
    @RequirePermission(P.profileOwn)
    @ApiOperation({ summary: 'Edit my profile (applied or sent to HR for approval)' })
    updateMe(@CurrentOrg() ctx: OrgContext, @Body() dto: UpdateOwnProfileDto) {
        return this.employees.updateOwn(ctx, dto);
    }

    @ApiOperation({ summary: 'Cancel my pending profile change request' })
    @Post('me/change-requests/:id/cancel')
    @RequirePermission(P.profileOwn)
    cancelOwnChangeRequest(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.employees.cancelOwnChangeRequest(ctx, id);
    }

    @Post('me/hr-notes/:id/acknowledge')
    @RequireOrgMember()
    @ApiOperation({ summary: 'Acknowledge an HR note shared with me' })
    acknowledge(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.records.acknowledgeNote(ctx, id);
    }

    @Get('change-requests')
    @RequireAnyPermission(P.update, P.profileOwn)
    @ApiOperation({ summary: 'Profile change requests (HR: scoped; employee: own)' })
    changeRequests(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ChangeRequestQuerySchema)) query: ChangeRequestQuery) {
        return this.employees.listChangeRequests(ctx, query);
    }

    @ApiOperation({ summary: 'Approve a profile change request and apply it to the employee (not your own)' })
    @Post('change-requests/:id/approve')
    @RequirePermission(P.update)
    approveChange(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: DecideChangeRequestDto) {
        return this.employees.decideChangeRequest(ctx, id, true, dto);
    }

    @ApiOperation({ summary: 'Reject a profile change request (not your own)' })
    @Post('change-requests/:id/reject')
    @RequirePermission(P.update)
    rejectChange(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: DecideChangeRequestDto) {
        return this.employees.decideChangeRequest(ctx, id, false, dto);
    }

    // ------------------------------------------------------------ employee record

    @Get('employees/:id')
    @RequireAnyPermission(P.read, P.directoryRead)
    @ApiOperation({ summary: 'Employee profile (restricted_fields lists what was stripped)' })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.employees.findOne(ctx, id);
    }

    @Post('employees')
    @RequirePermission(P.create)
    @ApiOperation({ summary: 'Create an employee from a member or a new hire' })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateEmployeeDto) {
        return this.employees.create(ctx, dto);
    }

    @ApiOperation({ summary: 'Update an employee record' })
    @Patch('employees/:id')
    @RequirePermission(P.update)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: UpdateEmployeeDto) {
        return this.employees.update(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Archive an employee' })
    @Post('employees/:id/archive')
    @RequirePermission(P.archive)
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.employees.archive(ctx, id);
    }

    @ApiOperation({ summary: 'Restore an archived employee' })
    @Post('employees/:id/restore')
    @RequirePermission(P.archive)
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.employees.restore(ctx, id);
    }

    @ApiOperation({ summary: 'Move an employee to the trash' })
    @Delete('employees/:id')
    @RequirePermission(P.delete)
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.employees.remove(ctx, id);
    }

    @Post('employees/:id/position')
    @RequirePermission(P.update)
    @ApiOperation({ summary: 'Change position / manager / department (effective-dated)' })
    changePosition(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: ChangePositionDto) {
        return this.employees.changePosition(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Complete onboarding (status becomes active)' })
    @Post('employees/:id/onboarding/complete')
    @RequirePermission(P.update)
    completeOnboarding(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.employees.completeOnboarding(ctx, id);
    }

    @ApiOperation({ summary: 'Start offboarding with a termination date (auto-starts the offboarding checklist)' })
    @Post('employees/:id/offboarding')
    @RequirePermission(P.offboard)
    startOffboarding(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: StartOffboardingDto) {
        return this.employees.startOffboarding(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Complete offboarding (terminates, ends position and compensation, cancels later leave)' })
    @Post('employees/:id/offboarding/complete')
    @RequirePermission(P.offboard)
    completeOffboarding(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.employees.completeOffboarding(ctx, id);
    }

    @ApiOperation({ summary: 'Set availability status, optionally for a date range (own or scoped)' })
    @Post('employees/:id/availability')
    @RequireAnyPermission(P.availability, P.profileOwn)
    setAvailability(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: SetAvailabilityDto) {
        return this.employees.setAvailability(ctx, id, dto);
    }

    // ------------------------------------------------------------ sub-records

    @ApiOperation({ summary: "List an employee's emergency contacts" })
    @Get('employees/:id/emergency-contacts')
    @RequireAnyPermission(P.personalRead, P.profileOwn)
    listContacts(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.records.listContacts(ctx, id);
    }

    @ApiOperation({ summary: 'Add an emergency contact' })
    @Post('employees/:id/emergency-contacts')
    @RequireAnyPermission(P.personalManage, P.profileOwn)
    addContact(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: EmergencyContactDto) {
        return this.records.addContact(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Update an emergency contact' })
    @Patch('employees/:id/emergency-contacts/:contactId')
    @RequireAnyPermission(P.personalManage, P.profileOwn)
    updateContact(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Param('contactId', uuid) contactId: Id, @Body() dto: UpdateEmergencyContactDto) {
        return this.records.updateContact(ctx, id, contactId, dto);
    }

    @ApiOperation({ summary: 'Move an emergency contact to the trash' })
    @Delete('employees/:id/emergency-contacts/:contactId')
    @RequireAnyPermission(P.personalManage, P.profileOwn)
    removeContact(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Param('contactId', uuid) contactId: Id) {
        return this.records.removeContact(ctx, id, contactId);
    }

    @ApiOperation({ summary: 'Add or update a language of an employee' })
    @Post('employees/:id/languages')
    @RequireAnyPermission(P.update, P.profileOwn)
    addLanguage(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: LanguageDto) {
        return this.records.addLanguage(ctx, id, dto);
    }

    @ApiOperation({ summary: "Move an employee's language to the trash" })
    @Delete('employees/:id/languages/:languageId')
    @RequireAnyPermission(P.update, P.profileOwn)
    removeLanguage(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Param('languageId', uuid) languageId: Id) {
        return this.records.removeLanguage(ctx, id, languageId);
    }

    @Get('employees/:id/compensation')
    @RequirePermission(P.compRead)
    @ApiOperation({ summary: 'Compensation history (sensitive, read is audited)' })
    listCompensation(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.records.listCompensation(ctx, id);
    }

    @ApiOperation({ summary: 'Add a compensation record (effective-dated, closes the previous one)' })
    @Post('employees/:id/compensation')
    @RequirePermission(P.compManage)
    addCompensation(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: CompensationDto) {
        return this.records.addCompensation(ctx, id, dto);
    }

    @ApiOperation({ summary: 'List equipment assigned to an employee' })
    @Get('employees/:id/equipment')
    @RequireAnyPermission(P.equipmentRead, P.directoryRead)
    listEquipment(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.records.listEquipment(ctx, id);
    }

    @ApiOperation({ summary: 'Assign equipment to an employee' })
    @Post('employees/:id/equipment')
    @RequirePermission(P.equipmentManage)
    addEquipment(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: EquipmentDto) {
        return this.records.addEquipment(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Update or mark returned an assigned equipment item' })
    @Patch('employees/:id/equipment/:equipmentId')
    @RequirePermission(P.equipmentManage)
    updateEquipment(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Param('equipmentId', uuid) equipmentId: Id, @Body() dto: UpdateEquipmentDto) {
        return this.records.updateEquipment(ctx, id, equipmentId, dto);
    }

    @ApiOperation({ summary: "List an employee's HR documents (without read permission only your own visible, non-confidential ones)" })
    @Get('employees/:id/documents')
    @RequireAnyPermission(P.docsRead, P.directoryRead)
    listDocuments(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.records.listDocuments(ctx, id);
    }

    @ApiOperation({ summary: 'Add or request an employee document' })
    @Post('employees/:id/documents')
    @RequirePermission(P.docsManage)
    addDocument(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: EmployeeDocumentDto) {
        return this.records.addDocument(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Update an employee document (including verification status)' })
    @Patch('employees/:id/documents/:documentId')
    @RequirePermission(P.docsManage)
    updateDocument(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Param('documentId', uuid) documentId: Id, @Body() dto: UpdateEmployeeDocumentDto) {
        return this.records.updateDocument(ctx, id, documentId, dto);
    }

    @ApiOperation({ summary: 'Move an employee document to the trash' })
    @Delete('employees/:id/documents/:documentId')
    @RequirePermission(P.docsManage)
    removeDocument(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Param('documentId', uuid) documentId: Id) {
        return this.records.removeDocument(ctx, id, documentId);
    }

    @ApiOperation({ summary: 'List HR notes of an employee (filtered by visibility)' })
    @Get('employees/:id/hr-notes')
    @RequireAnyPermission(P.notesRead, P.directoryRead)
    listNotes(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.records.listNotes(ctx, id);
    }

    @ApiOperation({ summary: 'Add an HR note (may ask the employee to acknowledge it)' })
    @Post('employees/:id/hr-notes')
    @RequirePermission(P.notesManage)
    addNote(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: HrNoteDto) {
        return this.records.addNote(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Update an HR note (keeps edit history)' })
    @Patch('employees/:id/hr-notes/:noteId')
    @RequirePermission(P.notesManage)
    updateNote(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Param('noteId', uuid) noteId: Id, @Body() dto: UpdateHrNoteDto) {
        return this.records.updateNote(ctx, id, noteId, dto);
    }

    @ApiOperation({ summary: 'Move an HR note to the trash' })
    @Delete('employees/:id/hr-notes/:noteId')
    @RequirePermission(P.notesManage)
    removeNote(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Param('noteId', uuid) noteId: Id) {
        return this.records.removeNote(ctx, id, noteId);
    }

    @ApiOperation({ summary: "List an employee's work schedules, newest first" })
    @Get('employees/:id/work-schedules')
    @RequireAnyPermission(P.read, P.directoryRead)
    getSchedule(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id) {
        return this.records.getSchedule(ctx, id);
    }

    @Put('employees/:id/work-schedule')
    @RequirePermission(P.update)
    @ApiOperation({ summary: 'Set a new effective-dated work schedule' })
    setSchedule(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: Id, @Body() dto: WorkScheduleDto) {
        return this.records.setSchedule(ctx, id, dto);
    }
}
