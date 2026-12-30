import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { BaseListQuery, BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';
import { P } from '../common/people.utils';
import { PerformanceService } from './performance.service';
import {
    CycleDto, FeedbackDto, FeedbackQuery, FeedbackQuerySchema, GoalDto, GoalQuery, GoalQuerySchema, GoalUpdateDto, LaunchCycleDto, ReviewDto, ReviewQuery, ReviewQuerySchema,
    UpdateCycleDto, UpdateGoalDto, UpdateReviewDto,
} from './performance.dto';

const uuid = new ParseUUIDPipe();
const READ = [P.perfReadOwn, P.perfReadAll, P.perfManage];

@ApiTags('People · Performance')
@ApiBearerAuth()
@Controller('people/performance')
@UseGuards(JwtGuard, PermissionsGuard)
export class PerformanceController {
    constructor(private readonly performance: PerformanceService) { }

    @ApiOperation({ summary: 'List review cycles with completion counts' })
    @Get('cycles')
    @RequireAnyPermission(P.perfReadAll, P.perfManage)
    cycles(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(BaseListQuerySchema)) query: BaseListQuery) {
        return this.performance.cycles(ctx, query);
    }

    @ApiOperation({ summary: 'Create a review cycle' })
    @Post('cycles')
    @RequirePermission(P.perfManage)
    createCycle(@CurrentOrg() ctx: OrgContext, @Body() dto: CycleDto) {
        return this.performance.createCycle(ctx, dto);
    }

    @ApiOperation({ summary: 'Update a review cycle' })
    @Patch('cycles/:id')
    @RequirePermission(P.perfManage)
    updateCycle(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: UpdateCycleDto) {
        return this.performance.updateCycle(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Launch a cycle (creates one review per eligible employee)' })
    @Post('cycles/:id/launch')
    @RequirePermission(P.perfManage)
    launch(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: LaunchCycleDto) {
        return this.performance.launch(ctx, id, dto);
    }

    @ApiOperation({ summary: 'List performance reviews (cycle, employee, status, mine=employee|reviewer)' })
    @Get('reviews')
    @RequireAnyPermission(...READ)
    reviews(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ReviewQuerySchema)) query: ReviewQuery) {
        return this.performance.reviews(ctx, query);
    }

    @ApiOperation({ summary: 'Get a review with its goals and feedback' })
    @Get('reviews/:id')
    @RequireAnyPermission(...READ)
    review(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.performance.review(ctx, id);
    }

    @ApiOperation({ summary: 'Create a review' })
    @Post('reviews')
    @RequirePermission(P.perfManage)
    createReview(@CurrentOrg() ctx: OrgContext, @Body() dto: ReviewDto) {
        return this.performance.createReview(ctx, dto);
    }

    @ApiOperation({ summary: 'Update a review (self assessment and comment by the employee, ratings by the reviewer)' })
    @Patch('reviews/:id')
    @RequireAnyPermission(...READ)
    updateReview(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: UpdateReviewDto) {
        return this.performance.updateReview(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Submit my self assessment' })
    @Post('reviews/:id/submit-self')
    @RequirePermission(P.perfReadOwn)
    submitSelf(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.performance.transition(ctx, id, 'submit-self');
    }

    @ApiOperation({ summary: 'Submit the manager review' })
    @Post('reviews/:id/submit')
    @RequirePermission(P.perfManage)
    submit(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.performance.transition(ctx, id, 'submit');
    }

    @ApiOperation({ summary: 'Complete a review' })
    @Post('reviews/:id/complete')
    @RequirePermission(P.perfManage)
    complete(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.performance.transition(ctx, id, 'complete');
    }

    @ApiOperation({ summary: 'Acknowledge my review' })
    @Post('reviews/:id/acknowledge')
    @RequirePermission(P.perfReadOwn)
    acknowledge(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.performance.transition(ctx, id, 'acknowledge');
    }

    @ApiOperation({ summary: 'List goals and key results (employee, status, kind, review filters)' })
    @Get('goals')
    @RequireAnyPermission(...READ)
    goals(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(GoalQuerySchema)) query: GoalQuery) {
        return this.performance.goals(ctx, query);
    }

    @ApiOperation({ summary: 'Create a goal or key result' })
    @Post('goals')
    @RequireAnyPermission(P.perfManage, P.perfReadOwn)
    createGoal(@CurrentOrg() ctx: OrgContext, @Body() dto: GoalDto) {
        return this.performance.createGoal(ctx, dto);
    }

    @ApiOperation({ summary: 'Update a goal' })
    @Patch('goals/:id')
    @RequireAnyPermission(P.perfManage, P.perfReadOwn)
    updateGoal(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: UpdateGoalDto) {
        return this.performance.updateGoal(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Move a goal to the trash' })
    @Delete('goals/:id')
    @RequireAnyPermission(P.perfManage, P.perfReadOwn)
    removeGoal(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.performance.removeGoal(ctx, id);
    }

    @ApiOperation({ summary: 'Check in on a goal (progress, value, status, note)' })
    @Post('goals/:id/updates')
    @RequireAnyPermission(P.perfManage, P.perfReadOwn)
    addGoalUpdate(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: GoalUpdateDto) {
        return this.performance.addGoalUpdate(ctx, id, dto);
    }

    @ApiOperation({ summary: 'List feedback visible to me (employee, kind filters)' })
    @Get('feedback')
    @RequireAnyPermission(...READ)
    feedback(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(FeedbackQuerySchema)) query: FeedbackQuery) {
        return this.performance.feedback(ctx, query);
    }

    @ApiOperation({ summary: 'Give feedback or recognition' })
    @Post('feedback')
    @RequireAnyPermission(...READ)
    addFeedback(@CurrentOrg() ctx: OrgContext, @Body() dto: FeedbackDto) {
        return this.performance.addFeedback(ctx, dto);
    }
}
