import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { LedgerPlanningService } from '../services/ledger-planning.service';
import { LedgerReportsService } from '../services/ledger-reports.service';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { LEDGER_READ_ANY, LEDGER_UPDATE_ANY } from '../ledger.constants';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe, ZParsed } from '@/shared/pipes/zod-validation.pipe';
import * as S from '../dto/ledger.schemas';
import { z } from 'zod';
import { LedgerRecordType, LedgerReportBasis } from 'generated/prisma';
import { ZBody } from '@/shared/pipes/zod-body.pipe';

/** 09 budgets, periods, VAT returns, insights and reports. */
@ApiTags('Ledger · Reports & planning')
@ApiBearerAuth()
@Controller('ledger')
@UseGuards(JwtGuard, PermissionsGuard)
export class LedgerReportsController {
    constructor(
        private readonly planning: LedgerPlanningService,
        private readonly reports: LedgerReportsService,
    ) { }

    @Get('dashboard')
    @RequireAnyPermission(...LEDGER_READ_ANY)
    @ApiOperation({
        summary: 'Get the ledger dashboard',
        description: [
            'Returns the income and expense overview for the range `from`–`to` (default: 1 January of this year to today) in the reporting currency.',
            '',
            'The response holds `totals` (income, expenses, net profit, margin, VAT collected and paid, payroll, recurring and operating expenses), `receivables` and `payables` (open and overdue amounts), `pending_review` count, monthly `trend`, the top 10 income and expense categories, `cash_position` per tracked payment method, `upcoming_expenses` from recurring templates in the next 30 days, and `can` flags telling which figures you may see.',
            '',
            '`basis` is `ACCRUAL` (default: by transaction date, net amounts) or `CASH` (by settlement date). Only posted records count, in the record types you can read. Amounts are numbers rounded to 2 decimals; records in other currencies are converted with their `fx_rate` when set.',
        ].join('\n'),
    })
    dashboard(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.ReportRangeSchema)) q: S.ReportRange) {
        return this.reports.dashboard(ctx, q);
    }

    @Get('reports/profit-loss')
    @RequirePermission('finance.profit_loss.read')
    @ApiOperation({
        summary: 'Get the profit and loss report',
        description: 'Returns the profit and loss statement for the range (default: this year to date) in the reporting currency: revenue and each expense P&L line with its categories, total expenses, net operating result and margin. `compare=previous_period` or `previous_year` adds a `comparison` over the matching earlier range (`compare_range`). `basis` is `ACCRUAL` (default) or `CASH`. Filters `branch_id`, `project_id`, `company_id`, `category_id` and `department_id` narrow the records. Only posted records count.',
    })
    async profitLoss(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.ReportRangeSchema)) q: S.ReportRange) {
        return this.reports.profitLoss(ctx, q);
    }

    @Get('reports/vat')
    @RequirePermission('finance.vat.read')
    @ApiOperation({
        summary: 'Get the VAT report',
        description: 'Returns VAT collected on income, VAT paid on expenses and net VAT for the range (default: this year to date), plus `groups` with the net amounts and VAT per `group_by`: `rate` (default), `category`, `counterparty` or `month`. Also lists the 12 most recent VAT returns. `basis` is `ACCRUAL` (default) or `CASH`. Only posted records count.',
    })
    vat(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.ReportRangeSchema)) q: S.ReportRange) {
        return this.reports.vat(ctx, q);
    }

    @Get('reports/cash-flow')
    @RequirePermission('finance.income.read', 'finance.expenses.read')
    @ApiOperation({
        summary: 'Get the cash flow report',
        description: 'Returns money in, money out and net per month for the range (default: this year to date), on cash basis: gross amounts by settlement date, in the reporting currency. Only posted records count.',
    })
    cashFlow(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.ReportRangeSchema)) q: S.ReportRange) {
        return this.reports.cashFlow(ctx, q);
    }

    @Get('reports/aging/:type')
    @RequireAnyPermission(...LEDGER_READ_ANY)
    @ApiOperation({
        summary: 'Get the aging report',
        description: 'Returns the posted records of one type that still have an amount remaining, oldest due date first, with days overdue and bucket, plus totals per bucket: `current`, `d1_30`, `d31_60`, `d61_90` and `d90_plus`. The due date (else the transaction date) decides the bucket. Use `income` for receivables and `expense` for payables.',
    })
    @ApiParam({ name: 'type', description: 'Record type to age (case-insensitive).', enum: ['income', 'expense'] })
    aging(@CurrentOrg() ctx: OrgContext, @Param('type', ZParsed(S.AgingTypeSchema)) type: S.AgingType) {
        return this.reports.aging(ctx, type === 'income' ? LedgerRecordType.INCOME : LedgerRecordType.EXPENSE);
    }

    @Get('profitability')
    @RequirePermission('finance.profitability.read')
    @ApiOperation({
        summary: 'Get profitability by project or customer',
        description: [
            'Returns revenue, costs and margin per project (`scope=PROJECT`, default) or per customer (`scope=CUSTOMER`) for the range (default: this year to date), sorted by gross profit.',
            '',
            'Each item has revenue (posted income, net), payments received and outstanding, direct expenses (posted expenses, net), employee costs and hours from approved time entries (duration × cost rate), total cost, gross profit and margin. `totals` adds them up. Amounts are numbers in the reporting currency, on accrual basis.',
        ].join('\n'),
    })
    profitability(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.ProfitabilityQuerySchema)) q: S.ProfitabilityQuery) {
        return this.reports.profitability(ctx, q);
    }

    @Get('budgets')
    @RequirePermission('finance.budgets.read')
    @ApiOperation({
        summary: 'List budgets',
        description: 'Returns the budgets of your organization, newest fiscal year first, each with `planned_total`, `actual_total` (posted expense net amounts in its categories, projects or departments), `used_percent` and the number of budget subjects. Filter by `year` and `status`. Budgets in the trash are left out. With organization-wide `finance.budgets.read` you see every budget; with a project scope you see only project budgets that plan one of your projects, with only those projects\' lines and actuals; branch or customer scopes see no budgets.',
    })
    budgets(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.BudgetQuerySchema)) q: z.infer<typeof S.BudgetQuerySchema>) {
        return this.planning.listBudgets(ctx, q.year, q.status);
    }

    @Get('budgets/:id')
    @RequirePermission('finance.budgets.read')
    @ApiOperation({
        summary: 'Get a budget',
        description: 'Returns one budget with its lines and `subjects`: for each category, project or department, the planned and actual amounts per fiscal month and in total, and an `over_warn` flag when the actual amount passes the warning percentage. A budget outside your scope or in the trash answers `404` `budget_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the budget (UUID).' })
    budget(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.planning.getBudget(ctx, id);
    }

    @Post('budgets')
    @RequirePermission('finance.budgets.manage')
    @ApiOperation({
        summary: 'Create a budget',
        description: 'Creates a yearly expense budget with planned amounts per month for categories, projects or departments (`scope`). Each line names a subject that matches the budget scope, and a subject has one amount per month (`409` `budget_line_subject` or `budget_line_duplicate`). Names are unique per fiscal year: `409` `budget_conflict`, or `409` `budget_in_trash` when a trashed budget holds the name. `warn_percent` sets the usage at which a subject is flagged. With a project-scoped `finance.budgets.manage` you can only create project budgets for your own projects (`403` `out_of_scope`).',
    })
    createBudget(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreateBudgetSchema)) dto: S.CreateBudgetDto) {
        return this.planning.createBudget(ctx, dto);
    }

    @Patch('budgets/:id')
    @RequirePermission('finance.budgets.manage')
    @ApiOperation({
        summary: 'Update a budget',
        description: 'Updates a budget; only the fields you send change. `lines`, when sent, replace all existing lines. Same validation and name rules as on create. With a project-scoped `finance.budgets.manage` you can only change project budgets whose lines are all your projects (`403` `out_of_scope`).',
    })
    @ApiParam({ name: 'id', description: 'ID of the budget (UUID).' })
    updateBudget(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.UpdateBudgetSchema)) dto: S.UpdateBudgetDto) {
        return this.planning.updateBudget(ctx, id, dto);
    }

    @Delete('budgets/:id')
    @RequirePermission('finance.budgets.manage')
    @ApiOperation({
        summary: 'Move a budget to the trash',
        description: 'Moves a budget to the trash, where it can be restored until the retention period ends. With a project-scoped `finance.budgets.manage` only project budgets whose lines are all your projects (`403` `out_of_scope`). Returns `id`, `trashed` and `purge_at`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the budget (UUID).' })
    deleteBudget(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.planning.deleteBudget(ctx, id);
    }

    @Get('periods')
    @RequireAnyPermission(...LEDGER_READ_ANY)
    @ApiOperation({
        summary: 'List financial periods',
        description: 'Returns the financial periods (months, quarters, years or custom ranges) of your organization, newest first, with their status (`OPEN`, `CLOSED` or `LOCKED`), who closed them and `_count` of records. Filter by `year`, `type` and `status`. Not paginated.',
    })
    periods(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.PeriodQuerySchema)) q: z.infer<typeof S.PeriodQuerySchema>) {
        return this.planning.listPeriods(ctx, q);
    }

    @Get('periods/:id')
    @RequireAnyPermission(...LEDGER_READ_ANY)
    @ApiOperation({
        summary: 'Get a financial period',
        description: 'Returns one period with its VAT returns and a `summary` of its figures on the chosen basis: the final summary stored when the period was closed or locked, else live figures. Answers `404` `period_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the period (UUID).' })
    @ApiQuery({ name: 'basis', required: false, description: 'Reporting basis of the summary. Default: `ACCRUAL`.', schema: { type: 'string', enum: ['ACCRUAL', 'CASH'] } })
    period(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query('basis') basis?: string) {
        return this.planning.getPeriod(ctx, id, basis === 'CASH' ? LedgerReportBasis.CASH : LedgerReportBasis.ACCRUAL);
    }

    @Post('periods')
    @RequirePermission('finance.periods.manage')
    @ApiOperation({
        summary: 'Create a financial period',
        description: 'Creates a financial period between `start_date` and `end_date` and links the records dated in it. Answers `409` `period_dates` when the end is before the start and `409` `period_conflict` when the same period already exists.',
    })
    createPeriod(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreatePeriodSchema)) dto: z.infer<typeof S.CreatePeriodSchema>) {
        return this.planning.createPeriod(ctx, dto);
    }

    @Post('periods/generate')
    @RequirePermission('finance.periods.manage')
    @ApiOperation({
        summary: 'Generate the periods of a fiscal year',
        description: 'Creates the month (default), quarter or year periods of a fiscal year, starting at the fiscal year start month in the ledger settings. Periods that already exist are skipped. Returns `{ "created": n }`.',
    })
    generatePeriods(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.GeneratePeriodsSchema)) dto: z.infer<typeof S.GeneratePeriodsSchema>) {
        return this.planning.generatePeriods(ctx, dto);
    }

    @Post('periods/:id/:action')
    @RequirePermission('finance.periods.manage')
    @ApiOperation({
        summary: 'Close, reopen or lock a financial period',
        description: [
            'Changes the status of a financial period:',
            '',
            '- `close`: an `OPEN` period becomes `CLOSED`. Records dated in it can no longer be created or changed. Refused while records in it wait for review (`409` `period_pending_records`) or when it is not open (`409` `period_not_open`).',
            '- `reopen`: a `CLOSED` period becomes `OPEN` again (`409` `period_not_closed` otherwise).',
            '- `lock`: the period is locked for good and cannot be reopened (`409` `period_locked` when already locked).',
            '',
            'Closing and locking store the final accrual and cash summaries of the period.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the period (UUID).' })
    @ApiParam({ name: 'action', description: 'Status change to make.', enum: ['close', 'reopen', 'lock'] })
    periodAction(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('action', ZParsed(S.PeriodActionSchema)) action: S.PeriodAction) {
        return this.planning.setPeriodStatus(ctx, id, action);
    }

    @Post('vat-returns')
    @RequirePermission('finance.vat.manage')
    @ApiOperation({
        summary: 'Prepare a VAT return',
        description: 'Prepares the draft VAT return of a closed or locked period on the chosen `basis` (default `ACCRUAL`), with VAT collected, VAT paid and net VAT from the VAT report. Calling it again refreshes the draft amounts. An open period answers `409` `period_not_closed`; a return that is already filed or paid answers `409` `vat_return_filed` and keeps its amounts unchanged. Publishes `finance.vat_return.prepared`.',
    })
    createVatReturn(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreateVatReturnSchema)) dto: S.CreateVatReturnDto) {
        return this.planning.createVatReturn(ctx, dto.period_id, dto.basis);
    }

    @Post('vat-returns/:id/:action')
    @RequirePermission('finance.vat.manage')
    @ApiOperation({
        summary: 'Mark a VAT return as filed or paid',
        description: 'Records the filing (`file`) of a draft VAT return, with an optional authority reference, a confirmation file from Files and notes, or the payment (`paid`) of a filed return. Errors: `409` `vat_return_filed` when filing a return that is not a draft, `409` `vat_return_not_filed` when paying a return that is not filed. Publishes `finance.vat_return.filed` or `finance.vat_return.paid`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the VAT return (UUID).' })
    @ApiParam({ name: 'action', description: 'Step to record.', enum: ['file', 'paid'] })
    vatReturnAction(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('action', ZParsed(S.VatReturnActionSchema)) action: S.VatReturnAction, @Body(ZBody(S.VatReturnActionBodySchema)) dto: S.VatReturnActionDto) {
        return this.planning.updateVatReturn(ctx, id, action, dto);
    }

    @Get('insights')
    @RequireAnyPermission(...LEDGER_READ_ANY)
    @ApiOperation({
        summary: 'List ledger insights',
        description: 'Returns a paginated list of ledger insights (unusual expenses, suspected duplicates, budget alerts, category suggestions…), newest first, with the record they refer to. Only `OPEN` insights are returned unless you set `status`; `kind` filters by kind. Insights about records you cannot read are left out.',
    })
    insights(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.InsightQuerySchema)) q: S.InsightQuery) {
        return this.planning.listInsights(ctx, q);
    }

    @Post('insights/detect')
    @RequireAnyPermission(...LEDGER_UPDATE_ANY)
    @ApiOperation({
        summary: 'Detect ledger insights',
        description: 'Scans expenses of the last 180 days for unusual amounts and suspected duplicates and checks budgets for overruns, creating new insights (never twice for the same record or budget). Runs only when AI or duplicate detection is enabled in the ledger settings; otherwise nothing is created. Returns `{ "created": n }`.',
    })
    detect(@CurrentOrg() ctx: OrgContext) {
        return this.planning.detectInsights(ctx);
    }

    @Post('insights/:id/:action')
    @RequireAnyPermission(...LEDGER_UPDATE_ANY)
    @ApiOperation({
        summary: 'Accept or dismiss an insight',
        description: 'Resolves an insight as `ACCEPTED` or `DISMISSED`. Accepting a category suggestion also sets the suggested category on its record. Resolving an insight about a record needs permission to update that record type. Answers `404` `insight_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the insight (UUID).' })
    @ApiParam({ name: 'action', description: 'How to resolve the insight.', enum: ['accept', 'dismiss'] })
    resolve(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('action', ZParsed(S.InsightActionSchema)) action: S.InsightAction) {
        return this.planning.resolveInsight(ctx, id, action === 'accept');
    }
}
