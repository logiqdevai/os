import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireOrgMember, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { DocsFormsService } from '../services/forms.service';
import {
    CreateAssignmentDto,
    CreateFormDto,
    FormQuery,
    FormQuerySchema,
    PublishFormDto,
    ReviewSubmissionDto,
    SubmissionQuery,
    SubmissionQuerySchema,
    SubmitFormDto,
    UpdateFormDto,
} from '../dto/form.dto';

const FORM_ID = { name: 'id', description: 'ID of the form (UUID).' };

@ApiTags('Docs · Forms')
@ApiBearerAuth()
@Controller('docs/forms')
@UseGuards(JwtGuard, PermissionsGuard)
export class DocsFormsController {
    constructor(private readonly forms: DocsFormsService) { }

    @Get()
    @RequirePermission('docs.forms.read')
    @ApiOperation({
        summary: 'List forms',
        description: [
            "Returns a paginated list of the organization's forms with their owner, space, number of responses (drafts excluded) and active assignments. Archived forms are excluded unless `archived=true`.",
            '',
            'Filter by `status` (`DRAFT`, `PUBLISHED`, `CLOSED`), `kind` and `space_id`; `search` matches form names. Sort with `order_by` set to `name`, `created_at`, `updated_at` (default) or `published_at`.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(FormQuerySchema)) query: FormQuery) {
        return this.forms.findAll(ctx, query);
    }

    @Get('assigned')
    @RequireOrgMember()
    @ApiOperation({
        summary: 'List my assigned forms',
        description: 'Returns your open form assignments: those still `PENDING`, `IN_PROGRESS` or `OVERDUE`, newest first, each with the assignment due date and message and the form name, description and kind. Assignments are completed automatically when you submit the form. Returns an empty list when the caller has no member identity. Available to every organization member.',
    })
    assigned(@CurrentOrg() ctx: OrgContext) {
        return this.forms.myAssignments(ctx);
    }

    @Get(':id')
    @RequirePermission('docs.forms.read')
    @ApiOperation({
        summary: 'Get a form',
        description: [
            'Returns a form with its current draft `fields_schema`, settings, owner, space, the list of published versions (newest first), response and assignment counts, and `public_link_enabled` (true for published anonymous forms).',
            '',
            'The draft schema can differ from the published version until you publish again. Answers `404` `form_not_found` when the form does not exist.',
        ].join('\n'),
    })
    @ApiParam(FORM_ID)
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.forms.findOne(ctx, id);
    }

    @Post()
    @RequirePermission('docs.forms.create')
    @ApiOperation({
        summary: 'Create a form',
        description: [
            'Creates a form in `DRAFT` status, owned by you. A unique slug is generated from the name. Respondents cannot see it until it is published.',
            '',
            '`fields_schema` is validated: field keys must be unique snake_case, choice fields need options and scale fields need `min` below `max` (`400` `form_fields_invalid` with the `issues`). Answers `400` `wiki_space_not_found` or `membership_not_found` for unknown references. Records `custom_form.created` and emits `docs.form.created`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateFormDto) {
        return this.forms.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('docs.forms.update')
    @ApiOperation({
        summary: 'Update a form',
        description: [
            'Updates the draft fields and settings of a form. Changes to `fields_schema` only reach respondents when you publish again; a published form keeps serving its latest published version until then.',
            '',
            '**Errors.** `400` `form_archived` for an archived form (unarchive it first); `409` `form_anonymous_locked` when changing `is_anonymous` after the first response; `400` `form_fields_invalid`, `wiki_space_not_found` or `membership_not_found`. Records `custom_form.updated` and emits `docs.form.updated`.',
        ].join('\n'),
    })
    @ApiParam(FORM_ID)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateFormDto) {
        return this.forms.update(ctx, id, dto);
    }

    @Post(':id/publish')
    @RequirePermission('docs.forms.update')
    @ApiOperation({
        summary: 'Publish a form',
        description: [
            'Freezes the current draft `fields_schema` as a new numbered version and sets the form to `PUBLISHED`, so it starts accepting responses (within `opens_at` and `closes_at`). Publishing again after edits creates the next version; earlier responses keep the version they were given on.',
            '',
            'A published anonymous form is also available on the public link. Answers `400` `form_empty` when the form has no questions. Records `custom_form.published` and emits `docs.form.published`.',
        ].join('\n'),
    })
    @ApiParam(FORM_ID)
    publish(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PublishFormDto) {
        return this.forms.publish(ctx, id, dto.change_summary);
    }

    @Post(':id/close')
    @RequirePermission('docs.forms.update')
    @ApiOperation({
        summary: 'Close a form',
        description: 'Sets the form to `CLOSED`: it stops accepting responses, including on the public link, while existing responses and assignments are kept. Reopen it to accept responses again. Records `custom_form.closed` and emits `docs.form.closed`.',
    })
    @ApiParam(FORM_ID)
    close(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.forms.setStatus(ctx, id, 'CLOSED');
    }

    @Post(':id/reopen')
    @RequirePermission('docs.forms.update')
    @ApiOperation({
        summary: 'Reopen a form',
        description: 'Sets a closed form back to `PUBLISHED` so it accepts responses again with its latest published version. Answers `400` `form_not_published` when the form was never published. Records `custom_form.published` and emits `docs.form.reopened`.',
    })
    @ApiParam(FORM_ID)
    reopen(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.forms.setStatus(ctx, id, 'PUBLISHED');
    }

    @Post(':id/archive')
    @RequirePermission('docs.forms.archive')
    @ApiOperation({
        summary: 'Archive a form',
        description: 'Sets the form to `ARCHIVED`: it stops accepting responses, leaves the default form list and cannot be edited, but is never purged and can be unarchived at any time. Responses are kept. Records `custom_form.archived` and emits `docs.form.archived`.',
    })
    @ApiParam(FORM_ID)
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.forms.setStatus(ctx, id, 'ARCHIVED');
    }

    @Post(':id/unarchive')
    @RequirePermission('docs.forms.archive')
    @ApiOperation({
        summary: 'Unarchive a form',
        description: 'Brings an archived form back: as `CLOSED` when it was published before (reopen it to accept responses), otherwise as `DRAFT`. Records the matching audit event and emits the matching `docs.form.*` event.',
    })
    @ApiParam(FORM_ID)
    unarchive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.forms.setStatus(ctx, id, 'DRAFT');
    }

    @Delete(':id')
    @RequirePermission('docs.forms.delete')
    @ApiOperation({
        summary: 'Delete a form',
        description: 'Moves the form, with its responses, versions and assignments, to the Docs trash. It can be restored from the trash until the trash period ends; after that it is deleted permanently with all its responses. Answers `404` `form_not_found` when the form does not exist. Returns `id`, `trashed: true` and `purge_at`.',
    })
    @ApiParam(FORM_ID)
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.forms.remove(ctx, id);
    }

    // --- Assignments -----------------------------------------------------------------------

    @Get(':id/assignments')
    @RequirePermission('docs.forms.read')
    @ApiOperation({
        summary: 'List form assignments',
        description: 'Returns every assignment of the form, newest first, including cancelled ones (`cancelled_at` set). Each has its `target_type` and `target_id`, `due_at`, `message`, `recipient_count` and `submitted_count`.',
    })
    @ApiParam(FORM_ID)
    assignments(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.forms.assignments(ctx, id);
    }

    @Get(':id/recipients')
    @RequirePermission('docs.forms.read')
    @ApiOperation({
        summary: 'List form recipients',
        description: 'Returns the people the form is assigned to through active assignments, with their member details, `status` (`PENDING`, `IN_PROGRESS`, `SUBMITTED`, `OVERDUE` or `CANCELLED`), `submitted_at` and the assignment they came from. For anonymous forms, completion is tracked but recipients are never linked to their responses.',
    })
    @ApiParam(FORM_ID)
    recipients(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.forms.recipients(ctx, id);
    }

    @Post(':id/assignments')
    @RequirePermission('docs.forms.assign')
    @ApiOperation({
        summary: 'Assign a form',
        description: [
            'Asks people to fill in a published form: one member, every active member of a team, department or branch, or the whole organization (`ORGANIZATION`, no `target_id`). The target is expanded to its active members when the assignment is created; people who join later are not added.',
            '',
            'Recipients see the form in their assigned forms until they submit it. Emits `docs.form.assigned` with the recipient membership IDs and due date, and records `custom_form.assigned`.',
            '',
            '**Errors.** `400` `form_not_published`, `form_assignment_target_required` or `form_assignment_empty` (nobody matches); `404` `team_not_found` or `branch_not_found`.',
        ].join('\n'),
    })
    @ApiParam(FORM_ID)
    assign(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateAssignmentDto) {
        return this.forms.assign(ctx, id, dto);
    }

    @Post(':id/assignments/:assignmentId/cancel')
    @RequirePermission('docs.forms.assign')
    @ApiOperation({
        summary: 'Cancel a form assignment',
        description: 'Cancels an assignment: recipients who have not submitted yet are marked `CANCELLED` and no longer see the form in their assigned forms. Responses already given are kept. Answers `404` `form_assignment_not_found` when the assignment is not active on this form. Records `custom_form.assignment_cancelled`.',
    })
    @ApiParam(FORM_ID)
    @ApiParam({ name: 'assignmentId', description: 'ID of the assignment to cancel (UUID).' })
    cancelAssignment(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('assignmentId', ParseUUIDPipe) assignmentId: string) {
        return this.forms.cancelAssignment(ctx, id, assignmentId);
    }

    // --- Filling ---------------------------------------------------------------------------

    @Get(':id/fill')
    @RequireOrgMember()
    @ApiOperation({
        summary: 'Get a form to fill in',
        description: [
            'Returns the latest published version of a form for a respondent: name, description, kind, `is_anonymous`, `allow_multiple_submissions`, `confirmation_message`, `closes_at`, `version_number`, the `fields` to render and `already_submitted`.',
            '',
            'Available to members the form is assigned to and to holders of `docs.forms.read`; anyone else gets `404` `form_not_found`. Answers `400` `form_closed` when the form is not published or outside its open window.',
        ].join('\n'),
    })
    @ApiParam(FORM_ID)
    fill(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.forms.forFilling(ctx, id);
    }

    @Post(':id/submissions')
    @RequireOrgMember()
    @ApiOperation({
        summary: 'Submit a form response',
        description: [
            'Submits your answers to the latest published version of a form, as `{ "<field_key>": value }`. Hidden and layout fields are ignored; answers are validated per field type (choices against their options, scales within range, emails and dates by format) and required fields must be filled.',
            '',
            'The response is `UNDER_REVIEW` when the form requires review, otherwise `SUBMITTED`. Any open assignments you have for the form are completed. Anonymous forms store no respondent. Records `form_submission.created` and emits `docs.form.submitted` (with the answers, except for anonymous forms).',
            '',
            '**Errors.** `400` `form_answers_invalid` with per-field `errors`; `400` `form_answers_too_large` above 64 KB; `400` `form_closed`; `409` `form_already_submitted` when only one response per person is allowed; `404` `form_not_found` when you may not fill it in.',
        ].join('\n'),
    })
    @ApiParam(FORM_ID)
    submit(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SubmitFormDto) {
        return this.forms.submit(ctx, id, dto.answers);
    }

    // --- Responses -------------------------------------------------------------------------

    @Get(':id/responses')
    @RequirePermission('docs.forms.read')
    @ApiOperation({
        summary: 'List form responses',
        description: [
            'Returns a paginated list of responses to the form, newest first (`order_direction=asc` for oldest first), with answers, status, respondent (named forms) and the form version they were given on. Drafts are excluded unless you filter on `status=DRAFT`.',
            '',
            'Responses to anonymous forms need `docs.forms.anonymous_responses.read` (`403` `permission_denied`), and every read of them is recorded in the audit log.',
        ].join('\n'),
    })
    @ApiParam(FORM_ID)
    responses(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(SubmissionQuerySchema)) query: SubmissionQuery) {
        return this.forms.submissions(ctx, id, query);
    }

    @Get(':id/summary')
    @RequirePermission('docs.forms.read')
    @ApiOperation({
        summary: 'Get a form summary',
        description: [
            'Summarises all non-draft responses (up to 5,000) per question: option counts for choice questions, the number of `yes` answers for checkboxes, the average for number and scale questions, and the response count plus the 3 latest answers for text questions (none for anonymous forms).',
            '',
            'Also returns `total_responses`, and the number of assigned `recipients` and `submitted_recipients`. Anonymous forms need `docs.forms.anonymous_responses.read`.',
        ].join('\n'),
    })
    @ApiParam(FORM_ID)
    summary(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.forms.summary(ctx, id);
    }

    @Patch(':id/responses/:submissionId')
    @RequirePermission('docs.forms.review')
    @ApiOperation({
        summary: 'Review a form response',
        description: [
            'Sets the review `status` of a response to `UNDER_REVIEW`, `REVIEWED` or `REJECTED`, with optional `review_notes`, and records who reviewed it and when.',
            '',
            'When the form lists reviewers, only those reviewers and the form owner can review (`403` `form_not_reviewer`). Answers `400` `form_review_status_invalid` for another status and `404` `form_submission_not_found` when the response is not on this form. Records `form_submission.reviewed` and emits `docs.form.response_reviewed`.',
        ].join('\n'),
    })
    @ApiParam(FORM_ID)
    @ApiParam({ name: 'submissionId', description: 'ID of the response (submission) to review (UUID).' })
    review(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('submissionId', ParseUUIDPipe) submissionId: string, @Body() dto: ReviewSubmissionDto) {
        return this.forms.review(ctx, id, submissionId, dto);
    }

    @Post(':id/export')
    @RequirePermission('docs.forms.export')
    @ApiOperation({
        summary: 'Export form responses',
        description: [
            'Returns all non-draft responses as CSV text in a JSON object: `{ filename, content }`. Columns are `submitted_at`, `status`, `respondent` (email; omitted for anonymous forms) and one column per question, in form order.',
            '',
            'Anonymous forms need `docs.forms.anonymous_responses.read` (`403` `permission_denied`). Every export records the `custom_form.exported` audit event.',
        ].join('\n'),
    })
    @ApiParam(FORM_ID)
    export(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.forms.exportCsv(ctx, id);
    }
}
