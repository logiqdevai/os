import { BadRequestException, ForbiddenException, HttpException, Injectable, Logger } from '@nestjs/common';
import { BoardKind, BoardTransferDirection, BoardTransferFormat, BoardTransferStatus, IntegrationCategory, IntegrationProvider, IntegrationStatus, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { AuditService } from '@/shared/audit/audit.service';
import { decryptJson } from '@/shared/utils/crypto/secret-box.utils';
import { safeFetch, UnsafeUrlError } from '@/shared/utils/safe-url/safe-url';
import { BOARD_PERMS, BoardsAccessService } from './boards-access.service';
import { BoardDocumentService } from './board-document.service';
import { BoardsService } from './boards.service';
import { HeadlessBoardEngine } from '../engine/headless-board-engine';
import {
    buildFromFigmaRest, canvasesFromNodesResponse, collectFigmaAssets, FigmaImportReport, FigmaUrlError, parseFigmaUrl,
} from '../engine/figma-rest-import';
import { FigmaImportDto } from '../dto/board-extensions.dto';

const FIGMA_API = 'https://api.figma.com';
export const FIGMA_NOT_CONNECTED_MESSAGE = 'Connect Figma in Admin → Integrations';

/** 21 §24 — limits of one Figma import (the file JSON, image fills and vector SVGs). */
const LIMITS = {
    fileJsonBytes: 60 * 1024 * 1024,
    imageBytes: 25 * 1024 * 1024,
    imagesTotalBytes: 200 * 1024 * 1024,
    maxImages: 300,
    svgBytes: 2 * 1024 * 1024,
    maxVectors: 600,
    svgBatch: 50,
    concurrency: 6,
    apiTimeoutMs: 60_000,
    downloadTimeoutMs: 30_000,
};

/** A Figma API failure with a readable message (the token never appears in it). */
class FigmaApiError extends Error {
    constructor(readonly status: number, message: string, readonly code: string) {
        super(message);
    }
}

async function readCapped(res: { body: any; headers: { get(name: string): string | null } }, max: number, what: string): Promise<Buffer> {
    const declared = Number(res.headers.get('content-length') ?? 0);
    if (declared > max) throw new FigmaApiError(413, `${what} is larger than ${Math.round(max / 1024 / 1024)} MB`, 'figma_too_large');
    const chunks: Buffer[] = [];
    let total = 0;
    if (!res.body) return Buffer.alloc(0);
    for await (const chunk of res.body as AsyncIterable<Uint8Array>) {
        total += chunk.length;
        if (total > max) {
            try { await (res.body as { cancel?: () => Promise<void> }).cancel?.(); } catch { /* already closed */ }
            throw new FigmaApiError(413, `${what} is larger than ${Math.round(max / 1024 / 1024)} MB`, 'figma_too_large');
        }
        chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
    const out: R[] = new Array(items.length);
    let next = 0;
    const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (next < items.length) {
            const i = next++;
            out[i] = await fn(items[i]);
        }
    });
    await Promise.all(workers);
    return out;
}

/**
 * 21 §8 — import a Figma file by its link with the organization's own Figma token (IntegrationConnection, category
 * DESIGN, provider FIGMA; 01 §157 BYOK). Read-only towards Figma. The REST JSON is converted by the headless engine
 * (figma-rest-import.ts) into a new board, or into new pages of an existing board the caller can edit.
 */
@Injectable()
export class BoardFigmaService {
    private readonly logger = new Logger(BoardFigmaService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly access: BoardsAccessService,
        private readonly docs: BoardDocumentService,
        private readonly boards: BoardsService,
        private readonly engine: HeadlessBoardEngine,
        private readonly audit: AuditService,
    ) { }

    /** The organization's Figma connection (default first, else the oldest active one). The token stays in memory for this call. */
    private async connection(organizationId: string): Promise<{ id: string; token: string }> {
        const conn = await this.prisma.integrationConnection.findFirst({
            where: { organization_id: organizationId, category: IntegrationCategory.DESIGN, provider: IntegrationProvider.FIGMA, status: IntegrationStatus.ACTIVE, disconnected_at: null },
            orderBy: [{ is_default: 'desc' }, { created_at: 'asc' }],
            select: { id: true, secret_ciphertext: true },
        });
        let token: string | undefined;
        try {
            token = conn?.secret_ciphertext ? decryptJson(conn.secret_ciphertext)?.access_token : undefined;
        } catch {
            token = undefined;
        }
        if (!conn || !token) throw new BadRequestException({ message: FIGMA_NOT_CONNECTED_MESSAGE, code: 'figma_not_connected' });
        return { id: conn.id, token };
    }

    /** Whether the organization has an active Figma connection (the app shows "Import from Figma" or a hint). */
    async status(ctx: OrgContext) {
        const conn = await this.prisma.integrationConnection.findFirst({
            where: { organization_id: ctx.organization_id, category: IntegrationCategory.DESIGN, provider: IntegrationProvider.FIGMA, status: IntegrationStatus.ACTIVE, disconnected_at: null },
            select: { id: true },
        });
        return { connected: !!conn, message: conn ? null : FIGMA_NOT_CONNECTED_MESSAGE };
    }

    private async api<T = any>(token: string, path: string, counter: { requests: number }): Promise<T> {
        counter.requests++;
        const res = await safeFetch(`${FIGMA_API}${path}`, { headers: { 'X-Figma-Token': token, Accept: 'application/json' }, timeoutMs: LIMITS.apiTimeoutMs });
        if (res.status !== 200) {
            const text = (await readCapped(res, 64 * 1024, 'Error').catch(() => Buffer.alloc(0))).toString('utf8');
            let err = '';
            try { err = String(JSON.parse(text)?.err ?? JSON.parse(text)?.message ?? ''); } catch { err = ''; }
            if (res.status === 403 || res.status === 401) throw new FigmaApiError(res.status, 'Figma refused access to this file. The connected token\'s account must be able to open it, with the "File content: read" scope.', 'figma_forbidden');
            if (res.status === 404) throw new FigmaApiError(404, 'Figma could not find this file. Check the link.', 'figma_file_not_found');
            if (res.status === 429) throw new FigmaApiError(429, 'Figma rate limit reached. Try again in a minute.', 'figma_rate_limited');
            throw new FigmaApiError(res.status, `Figma answered ${res.status}${err ? `: ${err.slice(0, 200)}` : ''}`, 'figma_error');
        }
        const body = await readCapped(res, LIMITS.fileJsonBytes, 'The Figma file');
        try {
            return JSON.parse(body.toString('utf8')) as T;
        } catch {
            throw new FigmaApiError(502, 'Figma sent an unreadable answer', 'figma_error');
        }
    }

    /** Download one rendered asset (image fill / SVG) from the URL Figma handed out. */
    private async download(url: string, max: number): Promise<Buffer | null> {
        try {
            const res = await safeFetch(url, { timeoutMs: LIMITS.downloadTimeoutMs, followRedirects: true });
            if (res.status !== 200) {
                await res.body?.cancel().catch(() => undefined);
                return null;
            }
            return await readCapped(res, max, 'The asset');
        } catch {
            return null;
        }
    }

    private async recordUsage(organizationId: string, connectionId: string, requests: number, failed: boolean, error?: string) {
        const now = new Date();
        const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
        try {
            await this.prisma.integrationUsageDaily.upsert({
                where: { integration_connection_id_date: { integration_connection_id: connectionId, date } },
                create: { organization_id: organizationId, integration_connection_id: connectionId, date, requests, failures: failed ? 1 : 0, units: BigInt(0), breakdown: {} },
                update: { requests: { increment: requests }, failures: { increment: failed ? 1 : 0 } },
            });
            await this.prisma.integrationConnection.update({
                where: { id: connectionId },
                data: { last_used_at: now, ...(failed && error ? { last_error: error.slice(0, 500), last_error_at: now } : !failed ? { last_error: null } : {}) },
            });
        } catch (e) {
            this.logger.warn(`Could not record Figma usage: ${(e as Error).message}`);
        }
    }

    /** Fetch the file (or one node), its image fills and the SVGs of vector layers. */
    private async fetchFile(token: string, ref: { fileKey: string; nodeId: string | null }, counter: { requests: number }) {
        const key = encodeURIComponent(ref.fileKey);
        let fileName: string;
        let canvases: any[];
        if (ref.nodeId) {
            const body = await this.api(token, `/v1/files/${key}/nodes?ids=${encodeURIComponent(ref.nodeId)}`, counter);
            fileName = typeof body?.name === 'string' ? body.name : 'Figma import';
            canvases = canvasesFromNodesResponse(body, ref.nodeId, fileName);
            if (!canvases.length) throw new FigmaApiError(404, `The node ${ref.nodeId} was not found in this Figma file`, 'figma_node_not_found');
        } else {
            const body = await this.api(token, `/v1/files/${key}`, counter);
            fileName = typeof body?.name === 'string' ? body.name : 'Figma import';
            canvases = (body?.document?.children ?? []).filter((c: any) => c?.type === 'CANVAS');
            if (!canvases.length) throw new FigmaApiError(422, 'This Figma file has no pages to import', 'figma_file_empty');
        }
        const assets = collectFigmaAssets(canvases);
        const warnings: string[] = [];

        // Image fills: one call maps every imageRef of the file to a download URL.
        const images = new Map<string, Uint8Array>();
        if (assets.imageRefs.length) {
            const fills = await this.api<{ meta?: { images?: Record<string, string> } }>(token, `/v1/files/${key}/images`, counter).catch((e: Error) => {
                warnings.push(`Image fills could not be listed: ${e.message}`);
                return null;
            });
            const urls = fills?.meta?.images ?? {};
            const refs = assets.imageRefs.filter((r) => typeof urls[r] === 'string').slice(0, LIMITS.maxImages);
            if (assets.imageRefs.length > LIMITS.maxImages) warnings.push(`Only the first ${LIMITS.maxImages} images were imported.`);
            let total = 0;
            await mapLimit(refs, LIMITS.concurrency, async (r) => {
                if (total > LIMITS.imagesTotalBytes) return;
                const bytes = await this.download(urls[r], LIMITS.imageBytes);
                if (bytes && total + bytes.length <= LIMITS.imagesTotalBytes) {
                    total += bytes.length;
                    images.set(r, new Uint8Array(bytes));
                }
            });
            if (total > LIMITS.imagesTotalBytes) warnings.push('Images over 200 MB in total were skipped.');
        }

        // Vector layers: Figma renders them as SVG (batched ids).
        const svgs = new Map<string, string>();
        const vectorIds = assets.vectorIds.slice(0, LIMITS.maxVectors);
        if (assets.vectorIds.length > LIMITS.maxVectors) warnings.push(`Only the first ${LIMITS.maxVectors} vector layers were imported as SVG; the rest are placeholders.`);
        for (let i = 0; i < vectorIds.length; i += LIMITS.svgBatch) {
            const batch = vectorIds.slice(i, i + LIMITS.svgBatch);
            const rendered = await this.api<{ images?: Record<string, string | null> }>(
                token, `/v1/images/${key}?ids=${encodeURIComponent(batch.join(','))}&format=svg&svg_include_id=false&svg_simplify_stroke=true`, counter,
            ).catch((e: Error) => {
                warnings.push(`Some vector layers could not be rendered: ${e.message}`);
                return null;
            });
            const urls = Object.entries(rendered?.images ?? {}).filter(([, u]) => typeof u === 'string') as [string, string][];
            await mapLimit(urls, LIMITS.concurrency, async ([id, url]) => {
                const bytes = await this.download(url, LIMITS.svgBytes);
                const text = bytes?.toString('utf8');
                if (text && text.includes('<svg')) svgs.set(id, text);
            });
        }
        return { fileName, canvases, images, svgs, warnings };
    }

    async import(ctx: OrgContext, dto: FigmaImportDto) {
        let ref: { fileKey: string; nodeId: string | null };
        try {
            ref = parseFigmaUrl(dto.url);
        } catch (e) {
            if (e instanceof FigmaUrlError) throw new BadRequestException({ message: e.message, code: e.code });
            throw e;
        }
        // Into an existing board: the caller must be able to edit it. A new board needs boards.boards.create.
        const target = dto.board_id ? await this.access.get(ctx, dto.board_id) : null;
        if (target) this.access.assert(target.caps, 'can_edit', 'Importing into this board needs the Editor role', 'board_read_only');
        else if (!ctx.can(BOARD_PERMS.create)) throw new ForbiddenException({ message: 'Importing needs boards.boards.create', code: 'permission_denied', permissions: [BOARD_PERMS.create] });

        const conn = await this.connection(ctx.organization_id);
        const job = await this.prisma.boardTransferJob.create({
            data: {
                organization_id: ctx.organization_id, board_id: dto.board_id ?? null, direction: BoardTransferDirection.IMPORT, format: BoardTransferFormat.FIGMA_REST,
                status: BoardTransferStatus.RUNNING, options: { file_key: ref.fileKey, node_id: ref.nodeId, title: dto.title ?? null }, created_by_membership_id: ctx.membership_id,
            },
        });
        const counter = { requests: 0 };
        try {
            const file = await this.fetchFile(conn.token, ref, counter);
            const m = await this.engine.load();
            let report: FigmaImportReport | null = null;
            let boardId: string;
            if (target) {
                await this.docs.edit(ctx, target.board, target.caps, async (s) => {
                    report = await buildFromFigmaRest(s, m.figmaApi.FigmaAPI, { fileName: file.fileName, canvases: file.canvases, images: file.images, svgs: file.svgs, reuseFirstPage: false, pagePrefix: `${file.fileName} / ` });
                });
                boardId = target.board.id;
            } else {
                const state = await this.engine.createDocument({
                    seed: async (s) => {
                        report = await buildFromFigmaRest(s, m.figmaApi.FigmaAPI, { fileName: file.fileName, canvases: file.canvases, images: file.images, svgs: file.svgs, reuseFirstPage: true });
                    },
                });
                const created = await this.boards.create(ctx, {
                    title: dto.title ?? file.fileName, kind: dto.kind ?? BoardKind.DESIGN, space_id: dto.space_id ?? null, folder_id: dto.folder_id ?? null,
                }, { state, created_from: 'import:figma_rest' });
                boardId = created.id;
            }
            const full = { ...(report as FigmaImportReport | null), file_key: ref.fileKey, node_id: ref.nodeId, warnings: [...file.warnings, ...((report as FigmaImportReport | null)?.warnings ?? [])].slice(0, 60), figma_requests: counter.requests };
            await this.prisma.boardTransferJob.update({ where: { id: job.id }, data: { status: BoardTransferStatus.COMPLETED, board_id: boardId, report: JSON.parse(JSON.stringify(full)) as Prisma.InputJsonValue, completed_at: new Date() } });
            await this.recordUsage(ctx.organization_id, conn.id, counter.requests, false);
            await this.audit.record(ctx, 'board.imported', {
                resource_type: 'board', resource_id: boardId,
                metadata: { format: BoardTransferFormat.FIGMA_REST, job_id: job.id, into_existing: !!target, file_key: ref.fileKey, node_id: ref.nodeId, pages: full.pages ?? 0, nodes: full.nodes ?? 0 },
            });
            return { job_id: job.id, board_id: boardId, format: BoardTransferFormat.FIGMA_REST, report: full };
        } catch (error) {
            const message = (error as Error).message?.slice(0, 2000) ?? 'Import failed';
            await this.prisma.boardTransferJob.update({ where: { id: job.id }, data: { status: BoardTransferStatus.FAILED, error: message, completed_at: new Date() } }).catch(() => undefined);
            const tokenProblem = error instanceof FigmaApiError && error.code === 'figma_forbidden';
            if (counter.requests) await this.recordUsage(ctx.organization_id, conn.id, counter.requests, true, tokenProblem ? message : undefined);
            if (error instanceof FigmaApiError) throw new BadRequestException({ message: error.message, code: error.code, job_id: job.id });
            if (error instanceof UnsafeUrlError) throw new BadRequestException({ message: 'Figma handed out an address that is not allowed', code: 'figma_error', job_id: job.id });
            if (error instanceof HttpException) throw error;
            const aborted = (error as Error).name === 'TimeoutError' || (error as Error).name === 'AbortError';
            this.logger.warn(`Figma import ${job.id} failed: ${message}`);
            throw new BadRequestException({ message: aborted ? 'Figma did not answer in time' : `Import failed: ${message}`, code: 'board_import_failed', job_id: job.id });
        }
    }
}
