import { Body, Controller, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { ReleaseNotesService } from '../services/release-notes.service';
import { PublishReleaseNotesInput, PublishReleaseNotesSchema } from '../dto/release-notes.dto';

/** 06 §9, §14 — release notes: AI draft (BYOK, never saved) and human publish. */
@ApiTags('Tasks · Releases')
@ApiBearerAuth()
@Controller('releases/:id/notes')
@UseGuards(JwtGuard, PermissionsGuard)
export class ReleaseNotesController {
    constructor(private readonly notes: ReleaseNotesService) { }

    @Post('draft')
    @RequirePermission('tasks.releases.manage')
    @ApiParam({ name: 'id', description: 'ID of the release (UUID).' })
    @ApiOperation({
        summary: 'Draft release notes with AI',
        description: [
            "Writes a Markdown draft of release notes from the release's tasks (the done ones when there are any, never cancelled ones, and only tasks you can see), grouped into New, Improved and Fixed. Customer-visible releases get plain-language notes without ticket keys. The draft is returned, not saved: edit it and publish it.",
            '',
            "The draft uses the organization's own AI provider key. The response has `available: true` with `notes` and `model`, or `available: false` with a `reason` and `message` (for example when no AI key is connected, or `no_tasks`). Either way `fallback` holds a draft built from the task list, and `task_count` the number of tasks used. AI drafts record `release.notes_ai_drafted` with token usage and cost.",
        ].join('\n'),
    })
    draft(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.notes.draft(ctx, id);
    }

    @Post('publish')
    @RequirePermission('tasks.releases.manage')
    @ApiParam({ name: 'id', description: 'ID of the release (UUID).' })
    @ApiOperation({
        summary: 'Publish release notes',
        description: 'Saves `notes` (Markdown) on the release and marks them published by you. Records `release.notes_published` and publishes `tasks.release.notes_published`, which shows in the activity feed and, for customer-visible releases, in the customer portal.',
    })
    publish(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(PublishReleaseNotesSchema)) dto: PublishReleaseNotesInput) {
        return this.notes.publish(ctx, id, dto);
    }
}
