import { ArgumentsHost, Catch, ExceptionFilter, HttpException, InternalServerErrorException, Logger } from '@nestjs/common';
import { BaseWsExceptionFilter } from '@nestjs/websockets';
import { Prisma } from 'generated/prisma';

/** Stable `code` per HTTP status when the thrower did not set one. */
const STATUS_CODES: Record<number, string> = {
    400: 'bad_request',
    401: 'unauthorized',
    402: 'payment_required',
    403: 'forbidden',
    404: 'not_found',
    405: 'method_not_allowed',
    406: 'not_acceptable',
    408: 'request_timeout',
    409: 'conflict',
    410: 'gone',
    412: 'precondition_failed',
    413: 'payload_too_large',
    415: 'unsupported_media_type',
    422: 'unprocessable_entity',
    429: 'rate_limited',
    500: 'internal_error',
    501: 'not_implemented',
    502: 'bad_gateway',
    503: 'service_unavailable',
    504: 'gateway_timeout',
};

const GENERIC_MESSAGES: Record<number, string> = {
    400: 'The request is invalid.',
    404: 'Not found.',
    409: 'This conflicts with an existing record.',
    429: 'Too many requests. Wait a moment and try again.',
    500: 'Something went wrong on our side. Please try again.',
    503: 'The service is temporarily unavailable. Please try again.',
};

/** Text that must never reach a client: stack frames, file paths, SQL, ORM internals. */
const INTERNAL_TEXT = /(\bprisma\b|invocation in|node_modules|\.[jt]s:\d+|[a-z]:\\|\/(src|dist|home|usr|var)\/|\n\s+at\s|duplicate key value|violates .*constraint|ECONNREFUSED|getaddrinfo)/i;
const SQL_TEXT = /\bSELECT\b[\s\S]+\bFROM\b|\bINSERT INTO\b|\bUPDATE\s+"?\w+"?\s+SET\b|\bDELETE FROM\b/;

interface ErrorBody {
    statusCode: number;
    code: string;
    message: string | string[];
    [key: string]: unknown;
}

/** Postgres SQLSTATE codes surfaced through the driver adapter (Prisma 7 with @prisma/adapter-pg). */
function sqlState(error: Prisma.PrismaClientKnownRequestError): string | null {
    const meta = (error.meta ?? {}) as Record<string, any>;
    const candidates = [meta.code, meta.driverAdapterError?.cause?.originalCode, meta.driverAdapterError?.cause?.code, (error as any).cause?.originalCode, (error as any).cause?.code];
    const found = candidates.find((c) => typeof c === 'string' && /^[0-9A-Z]{5}$/.test(c));
    return found ?? null;
}

/** Map Prisma errors to client errors. Unknown ones stay 500 (logged, generic body). */
function fromPrisma(error: unknown): ErrorBody | null {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
        switch (error.code) {
            case 'P2025':
            case 'P2001':
            case 'P2015':
            case 'P2018':
                return { statusCode: 404, code: 'not_found', message: GENERIC_MESSAGES[404] };
            case 'P2002':
                return { statusCode: 409, code: 'already_exists', message: 'A record with these values already exists.' };
            case 'P2003':
            case 'P2014':
                return { statusCode: 409, code: 'reference_conflict', message: 'This record is linked to other records, or a referenced record does not exist.' };
            case 'P2034':
                return { statusCode: 409, code: 'write_conflict', message: 'The record was changed at the same time by another request. Try again.' };
            case 'P2000':
                return { statusCode: 400, code: 'value_too_long', message: 'A value is too long.' };
            case 'P2006':
            case 'P2007':
            case 'P2009':
            case 'P2011':
            case 'P2012':
            case 'P2013':
            case 'P2019':
            case 'P2020':
            case 'P2023':
                return { statusCode: 400, code: 'invalid_input', message: GENERIC_MESSAGES[400] };
            case 'P2024':
                return { statusCode: 503, code: 'service_unavailable', message: GENERIC_MESSAGES[503] };
        }
        const state = sqlState(error);
        if (state === '23505') return { statusCode: 409, code: 'already_exists', message: 'A record with these values already exists.' };
        if (state === '23503') return { statusCode: 409, code: 'reference_conflict', message: 'This record is linked to other records, or a referenced record does not exist.' };
        // 22xxx data exceptions (bad uuid / number / date text, NUL bytes, value too long), 54000 program limits (index row too big).
        if (state && (state.startsWith('22') || state === '54000' || state === '23502' || state === '23514')) return { statusCode: 400, code: 'invalid_input', message: GENERIC_MESSAGES[400] };
        return null;
    }
    if (error instanceof Prisma.PrismaClientValidationError) return { statusCode: 400, code: 'invalid_input', message: GENERIC_MESSAGES[400] };
    if (error instanceof Prisma.PrismaClientInitializationError) return { statusCode: 503, code: 'service_unavailable', message: GENERIC_MESSAGES[503] };
    return null;
}

function fromHttpException(exception: HttpException): ErrorBody {
    const status = exception.getStatus();
    const raw = exception.getResponse();
    const body: Record<string, unknown> = typeof raw === 'string' ? { message: raw } : { ...(raw as Record<string, unknown>) };
    delete body.statusCode;

    let code = typeof body.code === 'string' && body.code ? body.code : null;
    if (!code) code = status === 400 && Array.isArray(body.message) ? 'validation_failed' : (STATUS_CODES[status] ?? (status >= 500 ? 'internal_error' : 'error'));

    let message = body.message as string | string[] | undefined;
    // A 500 never echoes its text (it is usually a wrapped internal error); an explicit code set by the thrower is kept.
    if (status === 500 || exception instanceof InternalServerErrorException) {
        return { statusCode: 500, code: typeof body.code === 'string' && body.code ? body.code : 'internal_error', message: GENERIC_MESSAGES[500] };
    }
    const leaks = (m: unknown) => typeof m === 'string' && (INTERNAL_TEXT.test(m) || SQL_TEXT.test(m));
    if (leaks(message) || (Array.isArray(message) && message.some(leaks))) message = GENERIC_MESSAGES[status] ?? GENERIC_MESSAGES[400];
    if (status === 429 && (!message || /ThrottlerException/.test(String(message)))) message = GENERIC_MESSAGES[429];
    if (message === undefined || message === null || message === '') message = GENERIC_MESSAGES[status] ?? exception.message;

    // Never pass through nested error objects or causes.
    delete body.cause;
    delete body.stack;
    return { ...body, statusCode: status, code, message };
}

/**
 * One error shape for every HTTP response: `{ statusCode, code, message, ...details }`.
 * - HttpExceptions keep their message and extra fields (`errors`, `permissions`, …) and always get a stable `code`.
 * - Known Prisma errors map to 400/404/409 without leaking SQL or model internals.
 * - Anything else is logged and answered with a generic 500 `internal_error`; stack traces never leave the server.
 * WebSocket errors are handed to Nest's default WS filter.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
    private readonly logger = new Logger('ExceptionFilter');
    private readonly ws = new BaseWsExceptionFilter();

    catch(exception: unknown, host: ArgumentsHost) {
        if (host.getType() === 'ws') return this.ws.catch(exception, host);
        if (host.getType() !== 'http') throw exception;

        const ctx = host.switchToHttp();
        const res = ctx.getResponse();
        const req = ctx.getRequest();

        let body: ErrorBody | null = null;
        if (exception instanceof HttpException) body = fromHttpException(exception);
        else body = fromPrisma(exception);

        if (!body) body = { statusCode: 500, code: 'internal_error', message: GENERIC_MESSAGES[500] };

        if (body.statusCode >= 500) {
            const error = exception as Error;
            this.logger.error(`${req?.method} ${req?.originalUrl ?? req?.url} → ${body.statusCode} ${error?.name ?? 'Error'}: ${error?.message ?? String(exception)}`, error?.stack);
        }

        if (res.headersSent) return;
        res.status(body.statusCode).json(body);
    }
}

