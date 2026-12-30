import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { P } from '../common/people.utils';
import { LeaveService } from './leave.service';
import { LeaveConfigService } from './leave-config.service';
import {
    AdjustBalanceDto, AssignPolicyDto, BranchHolidayDto, CancelLeaveDto, DecideLeaveDto, HolidayDto, HolidayQuerySchema, LeaveBalanceQuery, LeaveBalanceQuerySchema, LeaveCalendarQuery,
    LeaveCalendarQuerySchema, LeavePolicyDto, LeaveRequestDto, LeaveRequestQuery, LeaveRequestQuerySchema, LeaveTypeDto, UpdateHolidayDto, UpdateLeavePolicyDto, UpdateLeaveTypeDto,
} from './dto/leave.dto';

const uuid = new ParseUUIDPipe();
const LEAVE_READ = [P.leaveReadOwn, P.leaveReadAll, P.leaveApprove, P.leaveRequestOwn, P.leavePolicies, P.leaveBalances];

@ApiTags('People · Leave')
@ApiBearerAuth()
@Controller('people')
@UseGuards(JwtGuard, PermissionsGuard)
export class LeaveController {
    constructor(private readonly leave: LeaveService, private readonly config: LeaveConfigService) { }

    // ------------------------------------------------------------ requests

    @Get('leave-requests')
    @RequireAnyPermission(P.leaveReadOwn, P.leaveReadAll, P.leaveApprove)
    @ApiOperation({ summary: 'Leave requests (scope: own / all in scope / assigned to me). to_approve=true = my approval queue' })
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(LeaveRequestQuerySchema)) query: LeaveRequestQuery) {
        return this.leave.list(ctx, query);
    }

    @Post('leave-requests/preview')
    @RequireAnyPermission(P.leaveRequestOwn, P.leaveBalances)
    @ApiOperation({ summary: 'Working days, balance impact and conflicts of a request before saving' })
    preview(@CurrentOrg() ctx: OrgContext, @Body() dto: LeaveRequestDto) {
        return this.leave.preview(ctx, dto);
    }

    @ApiOperation({ summary: 'Get a leave request with its days and balance transactions' })
    @Get('leave-requests/:id')
    @RequireAnyPermission(P.leaveReadOwn, P.leaveReadAll, P.leaveApprove)
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.leave.findOne(ctx, id);
    }

    @Post('leave-requests')
    @RequireAnyPermission(P.leaveRequestOwn, P.leaveBalances)
    @ApiOperation({ summary: 'Request leave (own, or on behalf with manage_balances)' })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: LeaveRequestDto) {
        return this.leave.create(ctx, dto);
    }

    @ApiOperation({ summary: 'Submit a draft leave request (re-created, so the id changes)' })
    @Post('leave-requests/:id/submit')
    @RequireAnyPermission(P.leaveRequestOwn, P.leaveBalances)
    submit(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.leave.submit(ctx, id);
    }

    @ApiOperation({ summary: 'Approve a leave request (manager step, then HR when configured)' })
    @Post('leave-requests/:id/approve')
    @RequirePermission(P.leaveApprove)
    approve(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: DecideLeaveDto) {
        return this.leave.approve(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Reject a leave request and release the pending days' })
    @Post('leave-requests/:id/reject')
    @RequirePermission(P.leaveApprove)
    reject(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: DecideLeaveDto) {
        return this.leave.reject(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Cancel or withdraw a leave request and give back its days' })
    @Post('leave-requests/:id/cancel')
    @RequireAnyPermission(P.leaveRequestOwn, P.leaveBalances)
    cancel(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: CancelLeaveDto) {
        return this.leave.cancel(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Leave calendar with holidays and availability (from, to up to 3 months; team_id, branch_id)' })
    @Get('leave-calendar')
    @RequireAnyPermission(P.leaveReadOwn, P.leaveReadAll)
    calendar(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(LeaveCalendarQuerySchema)) query: LeaveCalendarQuery) {
        return this.leave.calendar(ctx, query);
    }

    // ------------------------------------------------------------ balances

    @ApiOperation({ summary: 'Leave balances per employee and leave type (scoped)' })
    @Get('leave-balances')
    @RequireAnyPermission(P.leaveReadOwn, P.leaveReadAll)
    balances(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(LeaveBalanceQuerySchema)) query: LeaveBalanceQuery) {
        return this.leave.balances(ctx, query);
    }

    @ApiOperation({ summary: 'List the transactions of a leave balance' })
    @Get('leave-balances/:id/transactions')
    @RequireAnyPermission(P.leaveReadOwn, P.leaveReadAll)
    transactions(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.leave.transactions(ctx, id);
    }

    @ApiOperation({ summary: 'Adjust a leave balance manually (reason recorded, audited)' })
    @Post('leave-balances/:id/adjust')
    @RequirePermission(P.leaveBalances)
    adjust(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: AdjustBalanceDto) {
        return this.leave.adjust(ctx, id, dto);
    }

    // ------------------------------------------------------------ configuration

    @ApiOperation({ summary: 'List leave types (archived=true includes archived)' })
    @Get('leave-types')
    @RequireAnyPermission(...LEAVE_READ)
    types(@CurrentOrg() ctx: OrgContext, @Query('archived') archived?: string) {
        return this.config.listTypes(ctx, archived === 'true');
    }

    @ApiOperation({ summary: 'Create a leave type' })
    @Post('leave-types')
    @RequirePermission(P.leavePolicies)
    createType(@CurrentOrg() ctx: OrgContext, @Body() dto: LeaveTypeDto) {
        return this.config.createType(ctx, dto);
    }

    @ApiOperation({ summary: 'Update a leave type' })
    @Patch('leave-types/:id')
    @RequirePermission(P.leavePolicies)
    updateType(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: UpdateLeaveTypeDto) {
        return this.config.updateType(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Archive a leave type' })
    @Post('leave-types/:id/archive')
    @RequirePermission(P.leavePolicies)
    archiveType(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.config.archiveType(ctx, id, true);
    }

    @ApiOperation({ summary: 'Restore an archived leave type' })
    @Post('leave-types/:id/restore')
    @RequirePermission(P.leavePolicies)
    restoreType(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.config.archiveType(ctx, id, false);
    }

    @ApiOperation({ summary: 'List leave policies (archived=true includes archived)' })
    @Get('leave-policies')
    @RequireAnyPermission(P.leavePolicies, P.leaveBalances, P.leaveReadAll)
    policies(@CurrentOrg() ctx: OrgContext, @Query('archived') archived?: string) {
        return this.config.listPolicies(ctx, archived === 'true');
    }

    @ApiOperation({ summary: 'Create a leave policy' })
    @Post('leave-policies')
    @RequirePermission(P.leavePolicies)
    createPolicy(@CurrentOrg() ctx: OrgContext, @Body() dto: LeavePolicyDto) {
        return this.config.createPolicy(ctx, dto);
    }

    @ApiOperation({ summary: 'Update a leave policy' })
    @Patch('leave-policies/:id')
    @RequirePermission(P.leavePolicies)
    updatePolicy(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: UpdateLeavePolicyDto) {
        return this.config.updatePolicy(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Archive a leave policy' })
    @Post('leave-policies/:id/archive')
    @RequirePermission(P.leavePolicies)
    archivePolicy(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.config.archivePolicy(ctx, id);
    }

    @ApiOperation({ summary: 'Restore an archived leave policy' })
    @Post('leave-policies/:id/restore')
    @RequirePermission(P.leavePolicies)
    restorePolicy(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.config.restorePolicy(ctx, id);
    }

    @ApiOperation({ summary: 'Assign a leave policy to an employee from a date' })
    @Post('leave-policies/:id/assign')
    @RequirePermission(P.leavePolicies)
    assignPolicy(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: AssignPolicyDto) {
        return this.config.assignPolicy(ctx, id, dto);
    }

    @ApiOperation({ summary: 'List company holidays (year filter, includes recurring)' })
    @Get('holidays')
    @RequireAnyPermission(...LEAVE_READ, P.attReadOwn, P.attReadAll, P.capacity)
    holidays(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(HolidayQuerySchema)) query: { year?: number }) {
        return this.config.listHolidays(ctx, query.year);
    }

    @ApiOperation({ summary: 'Create a company holiday' })
    @Post('holidays')
    @RequirePermission(P.leavePolicies)
    createHoliday(@CurrentOrg() ctx: OrgContext, @Body() dto: HolidayDto) {
        return this.config.createHoliday(ctx, dto);
    }

    @ApiOperation({ summary: 'Update a company holiday' })
    @Patch('holidays/:id')
    @RequirePermission(P.leavePolicies)
    updateHoliday(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: UpdateHolidayDto) {
        return this.config.updateHoliday(ctx, id, dto);
    }

    @ApiOperation({ summary: 'List the employees assigned to a leave policy' })
    @Get('leave-policies/:id/assignments')
    @RequireAnyPermission(P.leavePolicies, P.leaveBalances)
    policyAssignments(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.config.policyAssignments(ctx, id);
    }

    @Get('branch-holidays')
    @RequireAnyPermission(...LEAVE_READ, P.attReadOwn, P.attReadAll, P.capacity)
    @ApiOperation({ summary: 'Branch-specific holidays (BranchHoliday, 01 §122)' })
    branchHolidays(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(HolidayQuerySchema)) query: { year?: number; branch_id?: string }) {
        return this.config.listBranchHolidays(ctx, query.year, query.branch_id);
    }

    @ApiOperation({ summary: 'Create a branch-specific holiday' })
    @Post('branch-holidays')
    @RequirePermission(P.leavePolicies)
    createBranchHoliday(@CurrentOrg() ctx: OrgContext, @Body() dto: BranchHolidayDto) {
        return this.config.createBranchHoliday(ctx, dto);
    }

    @ApiOperation({ summary: 'Delete a branch-specific holiday' })
    @Delete('branch-holidays/:id')
    @RequirePermission(P.leavePolicies)
    removeBranchHoliday(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.config.removeBranchHoliday(ctx, id);
    }

    @ApiOperation({ summary: 'Delete a company holiday' })
    @Delete('holidays/:id')
    @RequirePermission(P.leavePolicies)
    removeHoliday(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.config.removeHoliday(ctx, id);
    }
}
