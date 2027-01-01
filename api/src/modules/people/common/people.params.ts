import { z } from 'zod';

export const EMPLOYEE_ID = { name: 'id', description: 'ID of the employee (UUID).' };

/** Zod twin of class-validator `@IsDateString()`: a `YYYY-MM-DD` date or an ISO 8601 date-time. */
export const zDateOrDateTime = z.union([z.string().date(), z.string().datetime({ offset: true })]);
