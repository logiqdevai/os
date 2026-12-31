import { Body, Controller, Get, Post, Query, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { DocsTransferService } from '../services/docs-transfer.service';
import { ExportDocsInput, ExportDocsSchema, ImportDocsInput, ImportDocsSchema } from '../dto/ai-transfer.dto';

const MAX_IMPORT_BYTES = 100 * 1024 * 1024;

/** 15 §2, §10 — Markdown import (a .md or a .zip of them) and export (zip of .md files with front matter). */
@ApiTags('Docs · Import & export')
@ApiBearerAuth()
@Controller('docs')
@UseGuards(JwtGuard, PermissionsGuard)
export class DocsTransferController {
    constructor(private readonly transfer: DocsTransferService) { }

    @Get('export')
    @RequirePermission('docs.pages.export')
    @ApiOperation({
        summary: 'Export pages as Markdown',
        description: [
            'Downloads a ZIP archive (`application/zip`) of Markdown files. The `scope` picks what is exported: `PAGE` (one page), `SUBTREE` (a page and all its sub-pages, the default) or `SPACE` (every page of a space).',
            '',
            'Only non-archived pages you can read are included, up to 5,000. Each page is one `.md` file named after its slug, with front matter (`title`, `icon`, `page_type`, `version`, `updated_at`, `source_id`); pages with sub-pages also get a folder of the same name, mirroring the tree. The archive can be imported again.',
            '',
            '**Errors.** `400` when `page_id` or `space_id` is missing for the chosen scope; `404` `wiki_page_not_found` or `wiki_space_not_found` when the root is not readable; `404` `wiki_export_empty` when nothing is exportable. Each export is logged as a transfer job, records `wiki_page.exported` and emits `docs.export.completed`.',
        ].join('\n'),
    })
    async export(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ExportDocsSchema)) query: ExportDocsInput): Promise<StreamableFile> {
        const out = await this.transfer.export(ctx, query);
        return new StreamableFile(out.buffer, { type: 'application/zip', length: out.buffer.length, disposition: `attachment; filename="${out.filename}"` });
    }

    @Post('import')
    @RequirePermission('docs.pages.import', 'docs.pages.create')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMPORT_BYTES, files: 1 } }))
    @ApiConsumes('multipart/form-data')
    @ApiBody({ description: 'Multipart form with the file and the target location.', schema: { type: 'object', required: ['file', 'space_id'], properties: { file: { type: 'string', format: 'binary', description: 'A `.md`, `.markdown` or `.txt` file, or a `.zip` of them (max 100 MB). Notion "Markdown & CSV" exports, including nested ZIPs, are supported.' }, space_id: { type: 'string', format: 'uuid', description: 'ID of the space to import into (UUID). You need edit access to it.' }, parent_page_id: { type: 'string', format: 'uuid', description: 'ID of a page in that space to import under (UUID). Omit or leave empty to import at the top level.' } } } })
    @ApiOperation({
        summary: 'Import Markdown pages',
        description: [
            'Creates pages from a Markdown file or a ZIP of Markdown files, at the top level of a space or under `parent_page_id`. Up to 500 pages per import.',
            '',
            '- Folders become parent pages; a `name.md` next to a `name/` folder becomes that parent. A common top folder is dropped, so a re-imported export lands where you choose.',
            '- The title comes from the front matter `title`, else from a leading `# Heading` (which is removed from the body), else from the file name. Front matter `page_type` and `icon` are applied when valid.',
            '- Notion exports are detected by their file names: block IDs are removed from titles, callouts become callout blocks, linked images and files (up to 25 MB each) are uploaded into their pages, and links between imported pages are rewritten. Notion databases are imported as a page per row.',
            '',
            'Each page is created like a manual create (version 1, audit and `docs.page.created` events). Returns `job_id`, `format` (`MARKDOWN` or `NOTION`), `page_count`, `asset_count`, `warnings` (truncated bodies, skipped files), up to 50 created `pages` and `root_page_id`.',
            '',
            '**Errors.** `400` `wiki_import_no_file`, `wiki_import_unsupported`, `wiki_import_bad_zip`, `wiki_import_empty` or `wiki_import_too_many`; `403` `wiki_access_denied` without edit access to the space. If the import fails midway, pages already created are kept and the job is marked failed.',
        ].join('\n'),
    })
    import(@CurrentOrg() ctx: OrgContext, @UploadedFile() file: { buffer: Buffer; originalname: string } | undefined, @Body(new ZodValidationPipe(ImportDocsSchema)) dto: ImportDocsInput) {
        if (file?.originalname) file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
        return this.transfer.import(ctx, file, dto);
    }

    @Get('transfers')
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'List import and export jobs',
        description: 'Returns the 20 most recent Markdown import and export jobs, newest first, with kind, format, scope, status, page and warning counts, any error report, and the space and page involved. You see only the jobs you started, unless you hold `docs.spaces.manage`, which shows every job in the organization.',
    })
    jobs(@CurrentOrg() ctx: OrgContext) {
        return this.transfer.jobs(ctx);
    }
}
