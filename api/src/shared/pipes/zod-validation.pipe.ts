import { Injectable, PipeTransform, BadRequestException } from '@nestjs/common';
import { ZodSchema, ZodError } from 'zod';

@Injectable()
export class ZodValidationPipe implements PipeTransform {
    constructor(private readonly schema: ZodSchema) { }

    transform(value: any) {
        try {
            return this.schema.parse(value);
        } catch (error) {
            if (error instanceof ZodError) {
                throw new BadRequestException({
                    message: 'Validation failed for query parameters',
                    errors: error.issues.map((err) => ({
                        field: err.path.join('.'),
                        message: err.message,
                    })),
                });
            }
            throw new BadRequestException('Invalid query parameters');
        }
    }
}

/** Shorthand used in controllers: `@Query(ZParsed(FeatureQuerySchema))`. */
export const ZParsed = (schema: ZodSchema) => new ZodValidationPipe(schema);
