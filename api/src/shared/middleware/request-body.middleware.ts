import type { NextFunction, Request, Response } from 'express';

/** Deepest JSON nesting accepted (rich docs stay well below this). */
export const MAX_BODY_DEPTH = 64;
/** Most JSON values (objects, arrays, scalars) accepted in one body. */
export const MAX_BODY_NODES = 250_000;

type BodyIssue = { status: number; code: string; message: string };

/**
 * Walks a parsed body without recursion. Rejects bodies nested deeper than MAX_BODY_DEPTH, with more than
 * MAX_BODY_NODES values, or with NUL characters in strings or keys (PostgreSQL text cannot store them).
 */
export function inspectBody(body: unknown): BodyIssue | null {
    if (body === null || typeof body !== 'object') return typeof body === 'string' && body.includes('\u0000') ? nulIssue() : null;
    const stack: [unknown, number][] = [[body, 1]];
    let nodes = 0;
    while (stack.length) {
        const [value, depth] = stack.pop()!;
        if (++nodes > MAX_BODY_NODES) return { status: 413, code: 'payload_too_large', message: 'The request body has too many values.' };
        if (typeof value === 'string') {
            if (value.includes('\u0000')) return nulIssue();
            continue;
        }
        if (value === null || typeof value !== 'object') continue;
        if (depth > MAX_BODY_DEPTH) return { status: 400, code: 'payload_too_deep', message: `The request body is nested too deeply (max ${MAX_BODY_DEPTH} levels).` };
        if (Array.isArray(value)) {
            for (const item of value) stack.push([item, depth + 1]);
        } else {
            for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
                if (key.includes('\u0000')) return nulIssue();
                stack.push([item, depth + 1]);
            }
        }
    }
    return null;
}

const nulIssue = (): BodyIssue => ({ status: 400, code: 'invalid_characters', message: 'The request contains a NUL character, which is not allowed.' });

/** Rejects unsafe parsed bodies with a 400/413 before they reach validation or the database. */
export function requestBodyGuard(req: Request, res: Response, next: NextFunction) {
    const issue = inspectBody(req.body);
    if (issue) return res.status(issue.status).json({ statusCode: issue.status, code: issue.code, message: issue.message });
    next();
}

/**
 * Express error handler for the body parsers (registered right after them). Without it, malformed or oversized
 * bodies fall through to Express' default handler, which answers with HTML and a stack trace outside production.
 */
export function bodyParserErrorHandler(err: any, _req: Request, res: Response, next: NextFunction) {
    if (!err) return next();
    if (res.headersSent) return next(err);
    const type: string | undefined = err.type;
    let status = typeof err.status === 'number' && err.status >= 400 && err.status < 500 ? err.status : 400;
    let code = 'bad_request';
    let message = 'The request body could not be read.';
    if (type === 'entity.too.large') {
        status = 413;
        code = 'payload_too_large';
        message = 'The request body is too large.';
    } else if (type === 'entity.parse.failed') {
        code = 'invalid_json';
        message = 'The request body is not valid JSON.';
    } else if (type === 'encoding.unsupported' || type === 'charset.unsupported') {
        status = 415;
        code = 'unsupported_media_type';
        message = 'The request body encoding is not supported.';
    } else if (type === 'parameters.too.many') {
        status = 413;
        code = 'payload_too_large';
        message = 'The request has too many parameters.';
    } else if (!type && !(typeof err.status === 'number' && err.status < 500)) {
        // An error from an earlier Express middleware: never let Express print it.
        status = 500;
        code = 'internal_error';
        message = 'Something went wrong on our side. Please try again.';
    }
    res.status(status).json({ statusCode: status, code, message });
}
