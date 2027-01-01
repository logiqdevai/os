import { Body, Controller, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { ProjectAiService } from '../services/project-ai.service';
import { DraftStatusUpdateInput, DraftStatusUpdateSchema } from '../dto/project-ai.dto';

/** 05 §39–40 — AI-assisted status updates (BYOK). A draft is never published automatically. */
@ApiTags('Projects · AI')
@ApiBearerAuth()
@Controller('projects/:projectId')
@UseGuards(JwtGuard, PermissionsGuard)
export class ProjectAiController {
    constructor(private readonly ai: ProjectAiService) { }

    @Post('status-updates/draft')
    @RequirePermission('projects.status_updates.publish')
    @ApiOperation({
        summary: 'Draft a status update with AI',
        description: [
            "Generates a draft status update from the project's facts for a period: tasks completed, in progress and due soon, milestones reached, upcoming and overdue, open risks and blockers, decisions and approved change requests. It runs on the organization's own AI provider connection.",
            '',
            "The period defaults to the day after the last published update's period (or the last 7 days) up to today; set it with `period_start` and `period_end`. Task facts are included only when you hold `tasks.tasks.read`, limited to your task scope.",
            '',
            '**With an AI connection** a draft is saved (`is_ai_generated: true`, not customer-visible, never published automatically) with a suggested `health` and the current task-based `progress_percent`. The response has `available: true`, the `draft`, the `model`, a `facts` summary and a rule-based `fallback`. An audit event records the model and token usage, and `projects.status_update.drafted` is emitted.',
            '',
            '**Without an AI connection** nothing is saved: the response has `available: false`, a `reason` and `message`, the `facts` summary and a fact-based `fallback` draft you can use as a starting point.',
            '',
            'Review and publish the draft with `POST .../status-updates/{id}/publish`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    draft(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Body(new ZodValidationPipe(DraftStatusUpdateSchema)) dto: DraftStatusUpdateInput) {
        return this.ai.draftStatusUpdate(ctx, projectId, dto);
    }
}
