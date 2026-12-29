import { ForbiddenException, Injectable } from '@nestjs/common';
import { Board } from 'generated/prisma';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { AuditService } from '@/shared/audit/audit.service';
import { BOARD_PERMS, BoardCapabilities, BoardsAccessService } from './boards-access.service';
import { BoardDocumentService } from './board-document.service';
import { BoardScriptRunner, codeHash, ScriptRunOutcome } from '../engine/script-runner';
import { ScriptRunDto } from '../dto/board-extensions.dto';

/** Code bodies up to this size are kept in the audit event; larger ones only by hash (21 §24). */
const AUDIT_CODE_MAX = 2 * 1024;

export interface ScriptRunResponse {
    ok: boolean;
    logs: string[];
    result: unknown;
    /** Layers created, changed or deleted (0 when the run failed: a failed run changes nothing). */
    changed_nodes: number;
    changed: { created: number; updated: number; deleted: number; ids: string[] };
    duration_ms: number;
    error: ScriptRunOutcome['error'];
}

/**
 * 21 §8 — Figma Plugin API scripts on a board. The script runs in the isolated worker (script-runner.ts) against the
 * board's current state; its Yjs update is applied through BoardDocumentService (stored, broadcast live), so members
 * see the result immediately. A script that throws or times out changes nothing.
 */
@Injectable()
export class BoardScriptsService {
    constructor(
        private readonly access: BoardsAccessService,
        private readonly docs: BoardDocumentService,
        private readonly runner: BoardScriptRunner,
        private readonly audit: AuditService,
    ) { }

    /** Run code on a board the caller may edit (shared by user scripts and organization plugins). */
    async execute(ctx: OrgContext, board: Board, caps: BoardCapabilities, input: { code: string; page?: string; inputs?: Record<string, unknown>; selection?: string[] }): Promise<ScriptRunResponse> {
        const outcome = await this.docs.applyExternal(ctx, board, caps, async (state) => {
            const out = await this.runner.run({ state, code: input.code, page: input.page, inputs: input.inputs, selection: input.selection });
            return { update: out.ok ? out.update : null, result: out };
        });
        const changed = outcome.ok ? outcome.changed : { created: 0, updated: 0, deleted: 0, ids: [] };
        return {
            ok: outcome.ok, logs: outcome.logs, result: outcome.ok ? outcome.result : null,
            changed_nodes: changed.created + changed.updated + changed.deleted, changed,
            duration_ms: outcome.duration_ms, error: outcome.error,
        };
    }

    /** Audit metadata of a run: never the code body above 2 KB, always its hash. */
    auditMeta(code: string, res: ScriptRunResponse, extra: Record<string, unknown> = {}) {
        return {
            ok: res.ok, duration_ms: res.duration_ms, changed_nodes: res.changed_nodes, code_hash: codeHash(code), code_bytes: Buffer.byteLength(code),
            ...(Buffer.byteLength(code) <= AUDIT_CODE_MAX ? { code } : {}),
            ...(res.error ? { error: `${res.error.name}: ${res.error.message}`.slice(0, 300), error_line: res.error.line } : {}),
            ...extra,
        };
    }

    /** POST /boards/:id/scripts/run — `boards.scripts.run` (sensitive) + the Editor role on the board. */
    async run(ctx: OrgContext, boardId: string, dto: ScriptRunDto): Promise<ScriptRunResponse> {
        if (!ctx.can(BOARD_PERMS.scripts)) throw new ForbiddenException({ message: 'Running scripts needs boards.scripts.run', code: 'permission_denied', permissions: [BOARD_PERMS.scripts] });
        const { board, caps } = await this.access.get(ctx, boardId);
        this.access.assert(caps, 'can_edit', 'Running a script needs the Editor role on this board', 'board_read_only');
        const res = await this.execute(ctx, board, caps, dto);
        await this.audit.record(ctx, 'board.script_run', { resource_type: 'board', resource_id: board.id, metadata: this.auditMeta(dto.code, res, { page: dto.page ?? null }) });
        return res;
    }
}
