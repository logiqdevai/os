import { Controller, Get, Header, Param, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiProduces, ApiTags } from '@nestjs/swagger';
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
    @ApiOperation({
        summary: 'Get API reference navigation',
        description: [
            'Returns the table of contents of this API reference: the API `title`, `version`, `base_url` and `operation_count`, then every section (alphabetical) with its tags and, per tag, every endpoint with its `method`, `path`, `summary`, `slug` and `deprecated` flag.',
            '',
            'Sections come from the part of a tag before ` · `. Use a tag `slug` and an endpoint `slug` with Get an endpoint reference or the llms.txt routes. Public: no authentication needed.',
        ].join('\n'),
    })
    nav() {
        return this.reference.nav();
    }

    @Get('openapi.json')
    @Public()
    @Header('Content-Type', 'application/json; charset=utf-8')
    @Header('Cache-Control', 'public, max-age=300')
    @ApiOperation({
        summary: 'Get the OpenAPI document',
        description: 'Returns the complete OpenAPI 3.0 document of the REST API, the same document this reference is built from. Use it to generate clients or import the API into tools such as Postman. Public and cacheable for 5 minutes. `404` `api_reference_missing` when the document is not available on this server.',
    })
    openapi() {
        return this.reference.spec();
    }

    @Get('operations/:tag/:slug')
    @Public()
@ApiParam({ name: 'tag', description: 'Slug of the tag, as returned in `slug` of a tag by Get API reference navigation (for example `crm-contacts`).' })
    @ApiParam({ name: 'slug', description: 'Slug of the endpoint within the tag, as returned in `slug` of an operation by Get API reference navigation (for example `create`).' })
    @ApiOperation({
        summary: 'Get an endpoint reference',
        description: [
            'Returns everything about one endpoint: method, path, summary and description, whether authentication is required, the permission keys it checks, and its path, query and header parameters.',
            '',
            'The request body and every response come with their schemas fully resolved (named schemas keep their name in `x-ref`) and a generated JSON example. Also includes the page `url`, its `llms_url`, and the `previous` and `next` endpoint in reference order. `404` `api_reference_endpoint_not_found` for an unknown tag or slug.',
        ].join('\n'),
    })
    operation(@Param('tag') tag: string, @Param('slug') endpoint: string) {
        return this.reference.operation(slug(tag), slug(endpoint));
    }

    @Get('llms.txt')
    @Public()
    @Header('Content-Type', 'text/plain; charset=utf-8')
    @ApiProduces('text/plain')
    @ApiOperation({
        summary: 'Get the API reference llms.txt index',
        description: 'Returns the API reference in the llms.txt format for AI agents: the introduction (base URL, authentication, organization header, pagination and error format), then every section and tag with its endpoints, each linking to its own Markdown page.',
    })
    llms() {
        return this.reference.llmsIndex();
    }

    @Get('llms-full.txt')
    @Public()
    @Header('Content-Type', 'text/plain; charset=utf-8')
    @ApiProduces('text/plain')
    @ApiOperation({
        summary: 'Get the full API reference as Markdown',
        description: 'Returns the introduction and every endpoint of the API as Markdown in one file (llms-full.txt): parameters, request body, responses and permissions, in reference order. Suited to AI agents that load the whole reference at once.',
    })
    llmsFull() {
        return this.reference.llmsFull();
    }

    @Get(':tag/llms.txt')
    @Public()
    @Header('Content-Type', 'text/plain; charset=utf-8')
@ApiParam({ name: 'tag', description: 'Slug of the tag, as returned in `slug` of a tag by Get API reference navigation (for example `crm-contacts`).' })
    @ApiProduces('text/plain')
    @ApiOperation({
        summary: "Get a tag's endpoints as Markdown",
        description: "Returns one tag's overview and all its endpoints in full as Markdown, for AI agents. The app serves this at any tag page URL plus `/llms.txt`. `404` `api_reference_tag_not_found` for an unknown tag.",
    })
    tagLlms(@Param('tag') tag: string) {
        return this.reference.tagMarkdown(slug(tag));
    }

    @Get(':tag/:slug/llms.txt')
    @Public()
    @Header('Content-Type', 'text/plain; charset=utf-8')
@ApiParam({ name: 'tag', description: 'Slug of the tag, as returned in `slug` of a tag by Get API reference navigation (for example `crm-contacts`).' })
    @ApiParam({ name: 'slug', description: 'Slug of the endpoint within the tag, as returned in `slug` of an operation by Get API reference navigation (for example `create`).' })
    @ApiProduces('text/plain')
    @ApiOperation({
        summary: 'Get an endpoint as Markdown',
        description: 'Returns one endpoint as Markdown (description, authentication, permissions, parameter tables, request body and responses), followed by links to its tag and the whole reference. The app serves this at any endpoint page URL plus `/llms.txt`. `404` `api_reference_endpoint_not_found` for an unknown tag or slug.',
    })
    endpointLlms(@Param('tag') tag: string, @Param('slug') endpoint: string) {
        return this.reference.endpointMarkdown(slug(tag), slug(endpoint));
    }
}
