import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import {
    AcceptSuggestion, AcceptSuggestionSchema, GenerateSuggestionsSchema, SuggestionQuery, SuggestionQuerySchema, TimeSuggestionsService,
} from './time-suggestions.service';

const BulkSchema = z.object({ ids: z.array(z.string().uuid()).min(1).max(100).describe('IDs of the suggestions to accept as proposed (1–100).') });

const SUGGESTION_ID = { name: 'id', description: 'ID of the time suggestion (UUID).' };

@ApiTags('Time · Suggestions')
@ApiBearerAuth()
@Controller('time/suggestions')
@UseGuards(JwtGuard, PermissionsGuard)
export class TimeSuggestionsController {
    constructor(private readonly suggestions: TimeSuggestionsService) { }

    @Get()
    @RequirePermission('time.entries.create_own')
    @ApiOperation({
        summary: 'List my time suggestions',
        description: 'Returns up to 200 of your own suggested time entries, newest day first, with their project, task and activity type, a `rationale` explaining where each came from and a `confidence` between 0 and 1. Defaults to `PENDING` suggestions; pass `status` for accepted, dismissed or expired ones, and `from` / `to` to limit the days. `totals` gives the count and the summed minutes.',
    })
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(SuggestionQuerySchema)) q: SuggestionQuery) {
        return this.suggestions.list(ctx, q);
    }

    @Post('generate')
    @RequirePermission('time.entries.create_own')
    @ApiOperation({
        summary: 'Generate time suggestions',
        description: [
            'Scans your recent activity and creates new `PENDING` suggestions. The range defaults to the last 14 days including today and can span at most about two months (`400` `range_too_long`).',
            '',
            '- **Calendar** (source `CALENDAR`), only when the organization turns on `calendar_capture_enabled` in the time settings: timed, non-recurring, non-cancelled events you organise or accepted (or tentatively accepted), 5 minutes to 8 hours long, rounded to 5 minutes, unless you already logged time for that event.',
            '- **Tasks** (source `TASK_ACTIVITY`): tasks you moved from in progress to review or done, suggesting the time spent in progress rounded to 15 minutes and capped at 8 hours, unless you already logged time on that task that day.',
            '',
            'Safe to call repeatedly: a source is never suggested twice, even after you dismissed it. Pending suggestions older than 30 days are marked `EXPIRED`. The response gives `created`, the numbers `scanned`, the `sources` used and the range used. With `ai_suggestions_enabled` on, the same scan also runs every morning for every member who can log time.',
        ].join('\n'),
    })
    generate(@CurrentOrg() ctx: OrgContext, @Body(new ZodValidationPipe(GenerateSuggestionsSchema)) dto: z.infer<typeof GenerateSuggestionsSchema>) {
        return this.suggestions.generate(ctx, dto);
    }

    @Post('accept')
    @RequirePermission('time.entries.create_own')
    @ApiOperation({
        summary: 'Accept several time suggestions',
        description: 'Accepts up to 100 pending suggestions as proposed, each creating a time entry. One failure (for example a locked period or a closed timesheet) does not stop the others. The response gives the number `accepted` and a `results` list with `ok` and, on failure, the `error` message per ID.',
    })
    acceptMany(@CurrentOrg() ctx: OrgContext, @Body(new ZodValidationPipe(BulkSchema)) dto: z.infer<typeof BulkSchema>) {
        return this.suggestions.acceptMany(ctx, dto.ids);
    }

    @Post(':id/accept')
    @RequirePermission('time.entries.create_own')
    @ApiOperation({
        summary: 'Accept a time suggestion',
        description: [
            'Turns a pending suggestion into a `DRAFT` time entry for you. The entry and the claim of the suggestion are saved in one transaction, so accepting the same suggestion twice at once creates one entry and the other call gets `409` `suggestion_reviewed`. Fields you send replace the suggested values; omitted fields keep them. The entry goes through the same validation, rate snapshots and timesheet rules as a manual entry, with source `CALENDAR` for calendar suggestions and `GENERATED` for task suggestions.',
            '',
            'The response has `suggestion_id` and the created `entry`. A suggestion that is no longer pending answers `409` `suggestion_reviewed`. Emits `time.suggestion.accepted`.',
        ].join('\n'),
    })
    @ApiParam(SUGGESTION_ID)
    accept(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(AcceptSuggestionSchema)) dto: AcceptSuggestion) {
        return this.suggestions.accept(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Dismiss a time suggestion',
        description: 'Marks a pending suggestion as `DISMISSED`. It is kept so the same calendar event or task change is never suggested again. A suggestion that is no longer pending answers `409` `suggestion_reviewed`.',
    })
    @ApiParam(SUGGESTION_ID)
    @Post(':id/dismiss')
    @RequirePermission('time.entries.create_own')
    dismiss(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.suggestions.dismiss(ctx, id);
    }
}
