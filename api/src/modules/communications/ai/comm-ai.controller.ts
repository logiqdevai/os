import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZBody } from '@/shared/pipes/zod-body.pipe';
import { CommAiService } from './comm-ai.service';
import { AiFeedbackInput, AiFeedbackSchema, AiGenerateInput, AiGenerateSchema } from './dto/comm-ai.dto';

/** AI writing assistant of module 11 (organization's own OpenAI connection). */
@ApiTags('Communications · AI assistant')
@ApiBearerAuth()
@Controller('communications/ai')
@UseGuards(JwtGuard, PermissionsGuard)
export class CommAiController {
    constructor(private readonly ai: CommAiService) { }

    @Get('status')
    @RequirePermission('communications.ai.use')
    @ApiOperation({
        summary: 'Get the AI assistant status',
        description: [
            'Tells whether the organization has an AI provider connection, so you can decide whether to offer the writing assistant before calling it.',
            '',
            "The response has `configured` (boolean), the `model` of the connection (or `null`) and a human-readable `message` explaining how to connect a provider when none is configured. The assistant always uses the organization's own provider key; no shared key is used.",
        ].join('\n'),
    })
    status(@CurrentOrg() ctx: OrgContext) {
        return this.ai.status(ctx);
    }

    @Post('generate')
    @RequirePermission('communications.ai.use')
    @ApiOperation({
        summary: 'Generate copy with the AI assistant',
        description: [
            "Drafts or rewrites email and SMS copy with the organization's own AI provider. Choose the job with `task`:",
            '',
            '- `SUBJECT_LINES`: up to 8 subject lines and a preheader, returned as `output.subject_lines` and `output.preheader`.',
            '- `WRITE_EMAIL`: a marketing email as `output.subject`, `output.preheader` and simple HTML in `output.body_html`.',
            '- `WRITE_SMS`: one SMS of at most about 300 characters in `output.body_text`.',
            '- `IMPROVE_TONE`: rewrites `subject` and `body` in the requested `tone`, keeping the format.',
            '- `TRANSLATE`: translates `subject` and `body` into `language` (English when omitted), keeping HTML tags and `{{variables}}`.',
            '',
            'Describe what you want in `prompt`; pass existing copy in `subject` and `body`. Personalization variables such as `{{first_name}}` are kept as written.',
            '',
            'When no AI provider is connected, or the provider answer cannot be used, the call still succeeds with `available: false`, a `reason` (for example `ai_not_configured` or `ai_provider_error`) and a `message`. On success the response has `available: true`, the `generation_id`, the `model` and the `output`. Each successful generation is stored in your history and records an audit event. Answers `404` `campaign_not_found` or `template_not_found` when `campaign_id` or `template_id` does not exist.',
        ].join('\n'),
    })
    generate(@CurrentOrg() ctx: OrgContext, @Body(ZBody(AiGenerateSchema)) dto: AiGenerateInput) {
        return this.ai.generate(ctx, dto);
    }

    @Get('generations')
    @RequirePermission('communications.ai.use')
    @ApiOperation({
        summary: 'List my recent AI generations',
        description: 'Returns your own 20 most recent AI generations, newest first, with the `task`, `channel`, `prompt`, `output`, `model`, `accepted` flag (kept, discarded or `null` when no feedback was given) and `created_at`. Generations requested by other members are never included.',
    })
    history(@CurrentOrg() ctx: OrgContext) {
        return this.ai.history(ctx);
    }

    @Post('generations/:id/feedback')
    @ApiParam({ name: 'id', description: 'ID of the AI generation (UUID), as returned in `generation_id`.' })
    @RequirePermission('communications.ai.use')
    @ApiOperation({
        summary: 'Record feedback on an AI generation',
        description: [
            'Marks a generated suggestion as kept (`accepted: true`) or discarded (`accepted: false`). Send it after the user decides, so the history reflects which suggestions were used.',
            '',
            'When a suggestion is kept and you pass `campaign_id`, the generation is linked to that campaign. Returns `{ id, accepted }`. Records an audit event. Answers `404` `ai_generation_not_found` when the generation does not exist in your organization.',
        ].join('\n'),
    })
    feedback(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(AiFeedbackSchema)) dto: AiFeedbackInput) {
        return this.ai.feedback(ctx, id, dto);
    }
}
