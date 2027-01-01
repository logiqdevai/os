import { z } from 'zod';

export const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'YYYY-MM-DD');

export const optionalText = (max = 2000) => z.string().max(max).nullable().optional();
