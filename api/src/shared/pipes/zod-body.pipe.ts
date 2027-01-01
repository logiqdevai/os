import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { ZodType } from 'zod';

/**
 * Validates a request body with the SAME zod schema the MCP tool uses (roles-and-permissions rule §5: one validation for
 * every channel). The error message is the first issue, so the UI can show it directly; `nameField` puts the failing
 * field in front of it.
 */
@Injectable()
export class ZodBodyPipe implements PipeTransform {
    constructor(private readonly schema: ZodType, private readonly options: { nameField: boolean } = { nameField: true }) { }

    transform(value: unknown) {
        const parsed = this.schema.safeParse(value ?? {});
        if (parsed.success) return parsed.data;
        const issues = parsed.error.issues;
        const first = issues[0];
        throw new BadRequestException({
            message: this.options.nameField ? `${first?.path?.join('.') || 'body'}: ${first?.message ?? 'invalid value'}` : (first?.message ?? 'Validation failed'),
            code: 'validation_failed',
            errors: issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
        });
    }
}

/** `name: Required` */
export const ZBody = (schema: ZodType) => new ZodBodyPipe(schema);

/** Administration screens show the message next to the form, without the field name: `Required`. */
export const AdminBody = (schema: ZodType) => new ZodBodyPipe(schema, { nameField: false });
