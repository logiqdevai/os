import { Controller, Get, Header, Param, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { Public } from '@/shared/authorization/decorators/require-permission.decorator';
import { ApiReferenceService } from './api-reference.service';

const SLUG = /^[a-z0-9-]+$/;
const slug = (s: string) => (SLUG.test(s) ? s : '-');

/**
 * The public API reference (no login), rendered by the web app at /api-reference: navigation, one endpoint at a time,
 * the OpenAPI document, and Markdown for AI agents — any reference page URL + `/llms.txt` (the app domain proxies
 * these paths here), plus `llms-full.txt`. Content: the committed OpenAPI document (`npm run openapi:generate`).
 * No permission keys: it documents the API, it reads no organization data.
 */
@ApiTags('Public · API reference')
@Controller('api-reference')
@UseGuards(JwtGuard)
export class ApiReferenceController {
    constructor(private readonly reference: ApiReferenceService) { }

    @Get('nav')
    @Public()
    @ApiOperation({ summary: 'API reference navigation: sections, tags and every endpoint (method, path, summary, slug) (public)' })
    nav() {
        return this.reference.nav();
    }

    @Get('openapi.json')
    @Public()
    @Header('Content-Type', 'application/json; charset=utf-8')
    @Header('Cache-Control', 'public, max-age=300')
    @ApiOperation({ summary: 'The OpenAPI 3.0 document of the REST API (public)' })
    openapi() {
        return this.reference.spec();
    }

    @Get('operations/:tag/:slug')
    @Public()
    @ApiOperation({ summary: 'One endpoint: parameters, request body and responses with schemas resolved, examples, previous / next (public)' })
    operation(@Param('tag') tag: string, @Param('slug') endpoint: string) {
        return this.reference.operation(slug(tag), slug(endpoint));
    }

    @Get('llms.txt')
    @Public()
    @Header('Content-Type', 'text/plain; charset=utf-8')
    @ApiOperation({ summary: 'llms.txt: the API introduction and every endpoint with a link to its Markdown (public)' })
    llms() {
        return this.reference.llmsIndex();
    }

    @Get('llms-full.txt')
    @Public()
    @Header('Content-Type', 'text/plain; charset=utf-8')
    @ApiOperation({ summary: 'llms-full.txt: every endpoint of the API as Markdown in one file (public)' })
    llmsFull() {
        return this.reference.llmsFull();
    }

    @Get(':tag/llms.txt')
    @Public()
    @Header('Content-Type', 'text/plain; charset=utf-8')
    @ApiOperation({ summary: "One tag's endpoints as Markdown, for AI agents (public)" })
    tagLlms(@Param('tag') tag: string) {
        return this.reference.tagMarkdown(slug(tag));
    }

    @Get(':tag/:slug/llms.txt')
    @Public()
    @Header('Content-Type', 'text/plain; charset=utf-8')
    @ApiOperation({ summary: 'One endpoint as Markdown, for AI agents (public)' })
    endpointLlms(@Param('tag') tag: string, @Param('slug') endpoint: string) {
        return this.reference.endpointMarkdown(slug(tag), slug(endpoint));
    }
}
