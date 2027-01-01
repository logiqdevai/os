import { BadRequestException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { Board, BoardKind, BoardTransferDirection, BoardTransferFormat, BoardTransferStatus, ModuleKey, Prisma, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { AuditService } from '@/shared/audit/audit.service';
import { DocumentsService } from '@/modules/files/services/documents.service';
import { BOARD_PERMS, BoardsAccessService } from './boards-access.service';
import { BoardDocumentService } from './board-document.service';
import { BoardsService } from './boards.service';
import { HeadlessBoardEngine } from '../engine/headless-board-engine';
import { addSticky } from '../engine/board-templates';
import { drawExcalidraw, parseExcalidraw } from '../engine/excalidraw-import';
import { BOARD_IMPORT_INTO_FORMATS, ExportDto, ImportDto } from '../dto/boards.dto';
import { EngineExportFormat } from '../engine/interfaces/headless-board-engine.interface';
import { IncomingFile } from '@/modules/files/interfaces/documents.interface';
import { EngineTargetError } from '../engine/board-engine.errors';

const MAX_IMPORT_BYTES = 50 * 1024 * 1024;

/** File extension → import format (POST /boards/imports/upload). */
const IMPORT_EXTENSIONS: Record<string, BoardTransferFormat> = {
    fig: BoardTransferFormat.FIG,
    svg: BoardTransferFormat.SVG,
    csv: BoardTransferFormat.CSV,
    mmd: BoardTransferFormat.MERMAID,
    mermaid: BoardTransferFormat.MERMAID,
    drawio: BoardTransferFormat.DRAWIO,
    dio: BoardTransferFormat.DRAWIO,
    xml: BoardTransferFormat.DRAWIO,
    sketch: BoardTransferFormat.SKETCH,
    pen: BoardTransferFormat.PEN,
    excalidraw: BoardTransferFormat.EXCALIDRAW,
};

/** Export format → engine IO format. TOKENS is written by the token tool instead. */
const ENGINE_EXPORTS: Partial<Record<BoardTransferFormat, EngineExportFormat>> = {
    FIG: 'fig', SVG: 'svg', PNG: 'png', JPG: 'jpg', WEBP: 'webp', PDF: 'pdf', PPTX: 'pptx', DRAWIO: 'drawio', HTML: 'html', CODE: 'tailwind-jsx',
};

/** Content type per export format (the engine's own type wins when it gives one). */
const EXPORT_MIME: Partial<Record<BoardTransferFormat, string>> = {
    FIG: 'application/octet-stream', SVG: 'image/svg+xml', PNG: 'image/png', JPG: 'image/jpeg', WEBP: 'image/webp', PDF: 'application/pdf',
    PPTX: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', DRAWIO: 'application/vnd.jgraph.mxfile',
    HTML: 'text/html; charset=utf-8', CODE: 'text/plain; charset=utf-8', TOKENS: 'application/json',
};

function slug(s: string) {
    return s.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 80) || 'board';
}

/** CSV → sticky lines: first column is the text, an optional `color` column picks the sticky color. */
function csvRows(text: string): { text: string; color?: string }[] {
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (!lines.length) return [];
    const split = (l: string) => (l.match(/("([^"]|"")*"|[^,]*)(,|$)/g) ?? []).map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"').trim()).filter((_, i, a) => i < a.length);
    const head = split(lines[0]).map((h) => h.toLowerCase());
    const hasHeader = head.includes('text') || head.includes('title') || head.includes('color');
    const textIdx = hasHeader ? Math.max(head.indexOf('text'), head.indexOf('title'), 0) : 0;
    const colorIdx = hasHeader ? head.indexOf('color') : -1;
    return (hasHeader ? lines.slice(1) : lines).map((l) => {
        const cells = split(l);
        return { text: cells[textIdx] ?? '', color: colorIdx >= 0 ? cells[colorIdx] : undefined };
    }).filter((r) => r.text).slice(0, 500);
}

/**
 * 21 §15 — import (.fig, Sketch, .pen, draw.io, Excalidraw, SVG, Mermaid, CSV) and export (.fig, SVG, PNG / JPG / WebP,
 * PDF, PPTX, draw.io, HTML, JSX code, design tokens). Files go through Documents (17): imports read the
 * source Document, exports are saved as a Document attached to the board and handed out as a signed download URL.
 */
@Injectable()
export class BoardTransferService {
    private readonly logger = new Logger(BoardTransferService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly access: BoardsAccessService,
        private readonly docs: BoardDocumentService,
        private readonly boards: BoardsService,
        private readonly engine: HeadlessBoardEngine,
        private readonly documents: DocumentsService,
        private readonly audit: AuditService,
    ) { }

    private async readDocument(ctx: OrgContext, documentId: string): Promise<{ bytes: Buffer; filename: string }> {
        const { stream, filename, size } = await this.documents.streamForCaller(ctx, documentId);
        if (size > MAX_IMPORT_BYTES) throw new BadRequestException({ message: 'The file is larger than 50 MB', code: 'board_import_too_large' });
        const chunks: Buffer[] = [];
        for await (const c of stream) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
        return { bytes: Buffer.concat(chunks), filename };
    }

    /** Import from an uploaded file (multipart) — the format follows the extension when not given. */
    async importUpload(ctx: OrgContext, file: IncomingFile, dto: Partial<ImportDto>) {
        if (!file?.buffer) throw new BadRequestException({ message: 'A file is required (multipart field "file")', code: 'file_required' });
        if (file.buffer.length > MAX_IMPORT_BYTES) throw new BadRequestException({ message: 'The file is larger than 50 MB', code: 'board_import_too_large' });
        const ext = (file.originalname.split('.').pop() ?? '').toLowerCase();
        const format = dto.format ?? IMPORT_EXTENSIONS[ext] ?? null;
        if (!format) throw new BadRequestException({ message: 'Unsupported file: use .fig, .sketch, .pen, .drawio, .excalidraw, .svg, .csv or .mmd', code: 'board_import_format' });
        const title = dto.title ?? file.originalname.replace(/\.[^.]+$/, '');
        return this.run(ctx, { ...dto, format, title } as ImportDto, file.buffer, file.originalname);
    }

    async import(ctx: OrgContext, dto: ImportDto) {
        let bytes: Buffer;
        let filename = dto.title ?? 'Imported board';
        if (dto.document_id) ({ bytes, filename } = await this.readDocument(ctx, dto.document_id));
        else if (dto.text !== undefined) {
            if (dto.format === BoardTransferFormat.FIG || dto.format === BoardTransferFormat.SKETCH) throw new BadRequestException({ message: 'A binary file (.fig, .sketch) needs document_id or an upload', code: 'board_import_source' });
            bytes = Buffer.from(dto.text, 'utf8');
        }
        else throw new BadRequestException({ message: 'Pass document_id or text (or upload a file)', code: 'board_import_source' });
        return this.run(ctx, dto, bytes, filename);
    }

    private async run(ctx: OrgContext, dto: ImportDto, bytes: Buffer, filename: string) {
        if (!ctx.can(BOARD_PERMS.create) && !dto.board_id) throw new ForbiddenException({ message: 'Importing needs boards.boards.create', code: 'permission_denied', permissions: [BOARD_PERMS.create] });
        if (dto.board_id && !BOARD_IMPORT_INTO_FORMATS.includes(dto.format)) {
            throw new BadRequestException({ message: `A ${dto.format} file is imported as a new board`, code: 'board_import_new_only' });
        }
        // Access to the target board is checked before anything is recorded.
        const target = dto.board_id ? await this.access.get(ctx, dto.board_id) : null;
        if (target) this.access.assert(target.caps, 'can_edit', 'Importing into a board needs the Editor role', 'board_read_only');
        const job = await this.prisma.boardTransferJob.create({
            data: { organization_id: ctx.organization_id, board_id: dto.board_id ?? null, direction: BoardTransferDirection.IMPORT, format: dto.format, status: BoardTransferStatus.RUNNING, source_document_id: dto.document_id ?? null, options: { title: dto.title ?? null, filename }, ...this.creator(ctx) },
        });
        try {
            const text = () => bytes.toString('utf8');
            let report: Record<string, unknown> = {};
            let boardId: string;
            if (target) {
                // Into an existing board: content is added to the current page.
                const { board, caps } = target;
                await this.docs.edit(ctx, board, caps, async (s) => {
                    if (dto.format === BoardTransferFormat.MERMAID) report = { result: await s.run('import_mermaid', { mermaid: text() }) };
                    else if (dto.format === BoardTransferFormat.SVG) report = { result: await s.run('import_svg', { svg: text(), x: 0, y: 0 }) };
                    else if (dto.format === BoardTransferFormat.CSV) {
                        const rows = csvRows(text());
                        const page = s.graph.getPages()[0]?.id;
                        for (let i = 0; i < rows.length; i++) await addSticky(s, page, 120 + (i % 6) * 260, 120 + Math.floor(i / 6) * 260, rows[i].text, rows[i].color);
                        report = { stickies: rows.length };
                    } else if (dto.format === BoardTransferFormat.EXCALIDRAW) {
                        const elements = parseExcalidraw(bytes);
                        // Below what the page already holds, so the drawing never lands on top of existing content.
                        const page = s.graph.getPages()[0];
                        const bottom = Math.max(0, ...((page?.childIds ?? []) as string[]).map((id) => s.graph.getNode(id)).filter(Boolean).map((n: any) => n.y + n.height));
                        const top = Math.min(0, ...elements.map((e) => e.y));
                        report = { ...(await drawExcalidraw(s, elements, { offset: { x: 0, y: bottom ? bottom + 200 - top : 0 } })) };
                    }
                });
                boardId = board.id;
            } else {
                let state: Uint8Array;
                let kind: BoardKind = dto.kind ?? BoardKind.WHITEBOARD;
                if (dto.format === BoardTransferFormat.FIG) {
                    const res = await this.engine.importFig(new Uint8Array(bytes));
                    state = res.state;
                    report = res.report;
                    kind = dto.kind ?? BoardKind.DESIGN;
                } else if (dto.format === BoardTransferFormat.SVG) {
                    state = await this.engine.importSvg(text());
                    kind = dto.kind ?? BoardKind.DESIGN;
                } else if (dto.format === BoardTransferFormat.MERMAID) {
                    const src = text();
                    state = await this.engine.createDocument({ pageName: 'Page 1', seed: async (s) => { report = { result: await s.run('import_mermaid', { mermaid: src }) }; } });
                    kind = dto.kind ?? BoardKind.DIAGRAM;
                } else if (dto.format === BoardTransferFormat.DRAWIO || dto.format === BoardTransferFormat.SKETCH || dto.format === BoardTransferFormat.PEN) {
                    const engineFormat = dto.format === BoardTransferFormat.DRAWIO ? 'drawio' : dto.format === BoardTransferFormat.SKETCH ? 'sketch' : 'pen';
                    const res = await this.engine.importDocument(new Uint8Array(bytes), engineFormat, filename);
                    state = res.state;
                    report = res.report;
                    kind = dto.kind ?? (dto.format === BoardTransferFormat.DRAWIO ? BoardKind.DIAGRAM : BoardKind.DESIGN);
                } else if (dto.format === BoardTransferFormat.EXCALIDRAW) {
                    const res = await this.engine.importExcalidraw(bytes);
                    state = res.state;
                    report = { ...res.report };
                    kind = dto.kind ?? BoardKind.WHITEBOARD;
                } else {
                    const rows = csvRows(text());
                    if (!rows.length) throw new BadRequestException({ message: 'The CSV has no rows', code: 'board_import_empty' });
                    state = await this.engine.createDocument({
                        pageName: 'Page 1', seed: async (s) => {
                            const page = s.graph.getPages()[0]?.id;
                            for (let i = 0; i < rows.length; i++) await addSticky(s, page, 120 + (i % 6) * 260, 120 + Math.floor(i / 6) * 260, rows[i].text, rows[i].color);
                        },
                    });
                    report = { stickies: rows.length };
                }
                const created = await this.boards.create(ctx, { title: dto.title ?? filename.replace(/\.[^.]+$/, '') ?? 'Imported board', kind, space_id: dto.space_id ?? null, folder_id: dto.folder_id ?? null }, { state, created_from: `import:${dto.format.toLowerCase()}` });
                boardId = created.id;
            }
            await this.prisma.boardTransferJob.update({ where: { id: job.id }, data: { status: BoardTransferStatus.COMPLETED, board_id: boardId, report: JSON.parse(JSON.stringify(report ?? {})), completed_at: new Date() } });
            await this.audit.record(ctx, 'board.imported', { resource_type: 'board', resource_id: boardId, metadata: { format: dto.format, job_id: job.id, into_existing: !!dto.board_id } });
            return { job_id: job.id, board_id: boardId, format: dto.format, report };
        } catch (error) {
            await this.prisma.boardTransferJob.update({ where: { id: job.id }, data: { status: BoardTransferStatus.FAILED, error: (error as Error).message?.slice(0, 2000), completed_at: new Date() } });
            if (error instanceof BadRequestException || error instanceof ForbiddenException) throw error;
            this.logger.warn(`Import ${job.id} failed: ${(error as Error).message}`);
            throw new BadRequestException({ message: `Import failed: ${(error as Error).message}`, code: 'board_import_failed' });
        }
    }

    /** The board, when the caller may export it. */
    private async exportable(ctx: OrgContext, boardId: string) {
        const { board, caps } = await this.access.get(ctx, boardId);
        if (!caps.can_export) throw new ForbiddenException({ message: 'Exporting this board is not allowed for your role', code: 'board_export_forbidden' });
        return board;
    }

    /** Who started a transfer job: a member, or a service account (API key). */
    private creator(ctx: OrgContext) {
        return { created_by_membership_id: ctx.membership_id, created_by_service_account_id: ctx.membership_id ? null : ctx.service_account_id };
    }

    /** Raw export bytes (streamed by the REST download endpoint; no Document is kept). */
    async exportBytes(ctx: OrgContext, boardId: string, dto: ExportDto) {
        return this.render(ctx, await this.exportable(ctx, boardId), dto);
    }

    private async render(ctx: OrgContext, board: Board, dto: ExportDto) {
        const boardId = board.id;
        const state = await this.docs.loadState(board.id);
        const name = slug(board.title);
        let out: { buffer: Buffer; filename: string; mimetype: string; warnings?: string[] };
        try {
            if (dto.format === BoardTransferFormat.TOKENS) {
                const tokens = await this.engine.exportTokens(state);
                if (!tokens.files) throw new EngineTargetError('This board has no variables or styles to export as tokens');
                out = { buffer: Buffer.from(tokens.json, 'utf8'), filename: `${name}.tokens.json`, mimetype: EXPORT_MIME.TOKENS!, warnings: tokens.issues };
            } else {
                const engineFormat = dto.format === BoardTransferFormat.CODE && dto.code === 'jsx' ? 'jsx' : ENGINE_EXPORTS[dto.format];
                if (!engineFormat) throw new BadRequestException({ message: `Export as ${dto.format} is not supported`, code: 'board_export_format' });
                const res = await this.engine.exportContent(state, engineFormat, { page: dto.page, node: dto.node, scale: dto.scale, quality: dto.quality });
                const ext = dto.format === BoardTransferFormat.CODE ? 'jsx' : res.extension;
                const text = /^(text\/|image\/svg|application\/json|application\/vnd\.jgraph)/.test(res.mimeType);
                out = { buffer: Buffer.from(res.data), filename: `${name}.${ext}`, mimetype: EXPORT_MIME[dto.format] ?? (text ? `${res.mimeType}; charset=utf-8` : res.mimeType), warnings: res.warnings };
            }
        } catch (error) {
            if (error instanceof EngineTargetError) throw new BadRequestException({ message: error.message, code: 'board_export_target' });
            if (error instanceof BadRequestException) throw error;
            this.logger.warn(`Export ${dto.format} of board ${boardId} failed: ${(error as Error).message}`);
            throw new BadRequestException({ message: `Export failed: ${(error as Error).message}`, code: 'board_export_failed' });
        }
        await this.audit.record(ctx, 'board.exported', { resource_type: 'board', resource_id: boardId, metadata: { format: dto.format, page: dto.page ?? null, node: dto.node ?? null, scale: dto.scale ?? null, bytes: out.buffer.length } });
        return out;
    }

    /** Export saved as a Document on the board (21 §15): returns the document and a signed download path. */
    async export(ctx: OrgContext, boardId: string, dto: ExportDto) {
        // Access is checked before the job is recorded, so a refused export leaves no job behind.
        const board = await this.exportable(ctx, boardId);
        const job = await this.prisma.boardTransferJob.create({ data: { organization_id: ctx.organization_id, board_id: boardId, direction: BoardTransferDirection.EXPORT, format: dto.format, status: BoardTransferStatus.RUNNING, options: { page: dto.page ?? null, node: dto.node ?? null, scale: dto.scale ?? null, quality: dto.quality ?? null, code: dto.code ?? null }, ...this.creator(ctx) } });
        try {
            const file = await this.render(ctx, board, dto);
            const doc = await this.documents.upload(ctx, { buffer: file.buffer, originalname: file.filename, mimetype: file.mimetype, size: file.buffer.length }, { entity_type: RecordEntityType.BOARD, entity_id: boardId, title: file.filename } as never, { source_module: ModuleKey.BOARDS, role: 'export', authorized_by_module: true }) as { id: string };
            const url = await this.documents.issueDownloadUrl(ctx, doc.id, { disposition: 'attachment' });
            await this.prisma.boardTransferJob.update({ where: { id: job.id }, data: { status: BoardTransferStatus.COMPLETED, result_document_id: doc.id, report: { bytes: file.buffer.length, warnings: file.warnings ?? [] }, completed_at: new Date() } });
            return { job_id: job.id, document_id: doc.id, download_path: url.path, filename: file.filename, size_bytes: file.buffer.length, expires_at: url.expires_at, warnings: file.warnings ?? [] };
        } catch (error) {
            await this.prisma.boardTransferJob.update({ where: { id: job.id }, data: { status: BoardTransferStatus.FAILED, error: (error as Error).message?.slice(0, 2000), completed_at: new Date() } });
            throw error;
        }
    }

    /** The caller's own jobs: a member's, or a service account's. Any other caller has none. */
    async jobs(ctx: OrgContext, boardId?: string) {
        const mine: Prisma.BoardTransferJobWhereInput | null = ctx.membership_id ? { created_by_membership_id: ctx.membership_id }
            : ctx.service_account_id ? { created_by_service_account_id: ctx.service_account_id } : null;
        if (!mine) return [];
        return this.prisma.boardTransferJob.findMany({
            where: { organization_id: ctx.organization_id, ...mine, ...(boardId ? { board_id: boardId } : {}) },
            orderBy: { created_at: 'desc' }, take: 50,
        });
    }
}
