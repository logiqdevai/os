import { z } from 'zod';

export const SendAssistantMessageSchema = z.object({
    /** Null / missing starts a new chat. */
    conversation_id: z.string().uuid().nullish(),
    text: z.string().trim().min(1).max(8000),
    /** The screen the member is on, so "this lead" can be resolved. */
    page: z.object({ path: z.string().max(300).regex(/^\//), title: z.string().max(200).nullish() }).nullish(),
});
export type SendAssistantMessageDto = z.infer<typeof SendAssistantMessageSchema>;

export const ApprovalDecisionSchema = z.object({
    message_id: z.string().uuid(),
    call_id: z.string().min(1).max(200),
    decision: z.enum(['approve', 'reject']),
    /**
     * With approve: also set this tool to Always allow in the member's MCP tool permissions (all their AI agents;
     * refused for sensitive or organization-restricted tools).
     */
    always_allow: z.boolean().optional(),
});
export type ApprovalDecisionDto = z.infer<typeof ApprovalDecisionSchema>;

export const AssistantConversationQuerySchema = z.object({
    q: z.string().trim().max(100).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
});
export type AssistantConversationQuery = z.infer<typeof AssistantConversationQuerySchema>;
