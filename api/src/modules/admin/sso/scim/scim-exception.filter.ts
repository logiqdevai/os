import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { SCIM_CONTENT_TYPE, ScimError, scimErrorBody } from './scim.utils';

/** Every /scim/v2 error in the RFC 7644 §3.12 shape (identity providers parse `status`, `scimType` and `detail`). */
@Catch()
export class ScimExceptionFilter implements ExceptionFilter {
    private readonly logger = new Logger(ScimExceptionFilter.name);

    catch(exception: unknown, host: ArgumentsHost) {
        const res = host.switchToHttp().getResponse<Response>();
        let status = 500;
        let detail = 'Internal error';
        let scimType: string | undefined;
        if (exception instanceof ScimError) {
            ({ status, detail, scimType } = exception);
        } else if (exception instanceof HttpException) {
            status = exception.getStatus();
            const body = exception.getResponse() as { message?: string | string[] } | string;
            detail = typeof body === 'string' ? body : Array.isArray(body?.message) ? body.message.join('; ') : (body?.message ?? exception.message);
        } else {
            this.logger.error(`SCIM request failed: ${(exception as Error)?.message ?? exception}`);
        }
        if (status === 401) res.setHeader('WWW-Authenticate', 'Bearer realm="scim"');
        res.status(status).setHeader('Content-Type', SCIM_CONTENT_TYPE);
        res.send(JSON.stringify(scimErrorBody(status, detail, scimType)));
    }
}
