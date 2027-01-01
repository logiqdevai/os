import { z } from 'zod';

export const ApproveSchema = z
    .object({
        organization_ids: z
            .array(z.string().uuid())
            .min(1)
            .max(50)
            .transform((ids) => [...new Set(ids)])
            .describe('IDs of the organizations to connect the MCP client to, each one of the `organizations` returned for this request. The client can then act in all of them.'),
        default_organization_id: z
            .string()
            .uuid()
            .optional()
            .describe('Organization a tool call runs in when it names none. Must be one of `organization_ids`; defaults to the first one.'),
    })
    .refine((v) => !v.default_organization_id || v.organization_ids.includes(v.default_organization_id), { message: 'default_organization_id must be one of organization_ids', path: ['default_organization_id'] });
export type ApproveInput = z.infer<typeof ApproveSchema>;
