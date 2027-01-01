import { z } from 'zod';

export const boardIdInput = z.object({ board_id: z.string().uuid() });

/** Path parameter with an OpenPencil scene id (`<session>:<n>`). */
export const boardNodeIdParam = z.string().min(1).max(64);
