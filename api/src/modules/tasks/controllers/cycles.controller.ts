import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CyclesService } from '../services/cycles.service';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { CycleQuery, CycleQuerySchema } from '../dto/task-query.schema';
import { CompleteCycleDto, CreateCycleDto, UpdateCycleDto } from '../dto/task-config.dto';

/** 06 §4 — cycles (sprints). */
@ApiTags('Tasks · Cycles')
@ApiBearerAuth()
@Controller('cycles')
@UseGuards(JwtGuard, PermissionsGuard)
export class CyclesController {
    constructor(private readonly cycles: CyclesService) { }

    @Get()
    @RequirePermission('tasks.tasks.read')
    @ApiOperation({
        summary: 'List cycles',
        description: 'Returns a paginated list of cycles (sprints), newest start date first, with their team and project. Each cycle has `progress`: task counts (`total`, `done`, `in_progress`, `cancelled`), estimate points (`points_total`, `points_done`) and `percent` done, counting only tasks you can see; cancelled tasks are excluded from the total. Filter by `team_id`, `project_id` and `status`; `search` matches the name.',
    })
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(CycleQuerySchema)) q: CycleQuery) {
        return this.cycles.list(ctx, q);
    }

    @Get(':id')
    @RequirePermission('tasks.tasks.read')
    @ApiParam({ name: 'id', description: 'ID of the cycle (UUID).' })
    @ApiOperation({
        summary: 'Get a cycle',
        description: 'Returns a cycle with its progress, its non-archived tasks you can see (in board order) and a daily `burndown` from start to end date: `remaining` open tasks at the end of each day (`null` for future days) next to an `ideal` straight line. Cancelled tasks are left out of the burndown. `404` `cycle_not_found`.',
    })
    get(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.cycles.get(ctx, id);
    }

    @Post()
    @RequirePermission('tasks.cycles.manage')
    @ApiOperation({
        summary: 'Create a cycle',
        description: 'Creates a cycle for a team (or without one) and optionally a project. Cycles are numbered per team, and the name defaults to `Cycle <number>`. The status is `ACTIVE` when today falls within the dates, otherwise `PLANNED`. Records `cycle.created` and publishes `tasks.cycle.created`. `400` `cycle_dates_invalid` when it ends before it starts, `400` `team_not_found` or `project_not_found`.',
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateCycleDto) {
        return this.cycles.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('tasks.cycles.manage')
    @ApiParam({ name: 'id', description: 'ID of the cycle (UUID).' })
    @ApiOperation({
        summary: 'Update a cycle',
        description: 'Changes the name, goal or dates of a cycle, or its `status`: set `ACTIVE` to start it, `PLANNED` or `CANCELLED` otherwise (complete it with the complete endpoint). A team can have only one active cycle (`409` `cycle_already_active`), and completed cycles cannot change (`409` `cycle_completed`). Starting a cycle records `cycle.started` and publishes `tasks.cycle.started`.',
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCycleDto) {
        return this.cycles.update(ctx, id, dto);
    }

    @Post(':id/complete')
    @RequirePermission('tasks.cycles.manage')
    @ApiParam({ name: 'id', description: 'ID of the cycle (UUID).' })
    @ApiOperation({
        summary: 'Complete a cycle',
        description: [
            "Marks the cycle `COMPLETED` and moves its unfinished tasks (any open status category) either to the team's next planned or active cycle (`carry_over: \"next\"`) or back to the backlog without a cycle (`\"backlog\"`). When the next cycle starts within a day and is still planned, it becomes active.",
            '',
            'Returns the cycle with `carried_over` (number of tasks moved) and `next_cycle`. **Errors.** `409` `cycle_no_next` when there is no next cycle, `409` `cycle_completed` when already completed. Records `cycle.completed` and publishes `tasks.cycle.completed`.',
        ].join('\n'),
    })
    complete(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CompleteCycleDto) {
        return this.cycles.complete(ctx, id, dto);
    }
}
