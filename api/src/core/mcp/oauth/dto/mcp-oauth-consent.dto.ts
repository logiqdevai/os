import { z } from 'zod';

export const ApproveSchema = z.object({ organization_id: z.string().uuid().describe('ID of the organization to connect the MCP client to. Must be one of the `organizations` returned for this request.') });
