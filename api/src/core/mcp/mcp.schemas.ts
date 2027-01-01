import { z } from 'zod';

/** Input of MCP tools that take one record id. */
export const idInput = z.object({ id: z.string().uuid() });
