import { Body, Controller, Get, HttpException, HttpStatus, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from '@/shared/authorization/decorators/require-permission.decorator';
import { DocsFormsService } from '../services/forms.service';
import { SubmitFormDto } from '../dto/form.dto';

const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 10;

/**
 * Public link for anonymous, published forms (15 §5). No credential; the organization comes from the form.
 * Basic per-IP rate limit (10 submissions / minute) and a 64 KB answers cap in the service.
 */
@ApiTags('Docs · Public forms')
@Controller('public/forms')
export class DocsPublicFormsController {
    private readonly hits = new Map<string, number[]>();

    constructor(private readonly forms: DocsFormsService) { }

    @Get(':id')
    @Public()
    @ApiOperation({
        summary: 'Get a public form',
        description: [
            'Returns the definition of a form for its public link, without authentication: name, description, `organization_name`, `confirmation_message`, `closes_at`, `version_number` and the `fields` to render.',
            '',
            'Only anonymous forms that are published and inside their open window are available; any other form answers `404` `form_not_available`, without revealing whether it exists.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the form (UUID), as in its public link.' })
    get(@Param('id', ParseUUIDPipe) id: string) {
        return this.forms.publicForm(id);
    }

    @Post(':id/submissions')
    @Public()
    @ApiOperation({
        summary: 'Submit a public form response',
        description: [
            'Submits an anonymous response to a public form, without authentication. Answers are sent as `{ "<field_key>": value }` and validated exactly like a member submission; no respondent, IP address or user agent is stored.',
            '',
            'Returns `success`, the form `confirmation_message` and the response `id`. The response counts in the form results and emits `docs.form.submitted`.',
            '',
            '**Errors.** `404` `form_not_available` when the form is not public or not open; `400` `form_answers_invalid` (with per-field `errors`) or `form_answers_too_large` (over 64 KB); `429` `rate_limited` after 10 submissions per minute from one IP address for the same form.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the form (UUID), as in its public link.' })
    submit(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SubmitFormDto, @Req() req: Request) {
        this.rateLimit(`${req.ip}:${id}`);
        return this.forms.submitPublic(id, dto.answers, { ip: null, user_agent: null });
    }

    private rateLimit(key: string) {
        const now = Date.now();
        const recent = (this.hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
        if (recent.length >= MAX_PER_WINDOW) throw new HttpException({ message: 'Too many submissions. Try again in a minute.', code: 'rate_limited' }, HttpStatus.TOO_MANY_REQUESTS);
        recent.push(now);
        this.hits.set(key, recent);
        if (this.hits.size > 5000) for (const [k, v] of this.hits) if (!v.some((t) => now - t < WINDOW_MS)) this.hits.delete(k);
    }
}
