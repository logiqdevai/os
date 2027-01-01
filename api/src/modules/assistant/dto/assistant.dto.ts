import { z } from 'zod';

export const SendAssistantMessageSchema = z.object({
    /** Null / missing starts a new chat. */
    conversation_id: z.string().uuid().nullish().describe('Chat to continue. Omit or send `null` to start a new chat.'),
    text: z.string().trim().min(1).max(8000).describe('Your message to the assistant (up to 8000 characters).'),
    /** The screen the member is on, so "this lead" can be resolved. */
    page: z.object({ path: z.string().max(300).regex(/^\//).describe('App path of the screen, starting with `/`, for example `/crm/leads/<id>`.'), title: z.string().max(200).nullish().describe('Title of the screen.') }).nullish().describe('The screen the user is on, so the assistant can resolve references such as "this lead".'),
});
export type SendAssistantMessageDto = z.infer<typeof SendAssistantMessageSchema>;

export const ApprovalDecisionSchema = z.object({
    message_id: z.string().uuid().describe('ID of the assistant message that holds the proposed action.'),
    call_id: z.string().min(1).max(200).describe('`id` of the `tool_call` part waiting for approval.'),
    decision: z.enum(['approve', 'reject']).describe('`approve` runs the action with your permissions; `reject` cancels it.'),
    /**
     * With approve: also set this tool to Always allow in the member's MCP tool permissions (all their AI agents;
     * refused for sensitive or organization-restricted tools).
     */
    always_allow: z.boolean().optional().describe('With `approve`: also set this tool to Always allow for all your AI agents. Refused for sensitive or organization-restricted tools.'),
});
export type ApprovalDecisionDto = z.infer<typeof ApprovalDecisionSchema>;

export const AssistantConversationQuerySchema = z.object({
    q: z.string().trim().max(100).optional().describe('Filter chats whose title contains this text (case-insensitive).'),
    limit: z.coerce.number().int().min(1).max(100).optional().describe('Maximum number of chats to return. Default 30.'),
});
export type AssistantConversationQuery = z.infer<typeof AssistantConversationQuerySchema>;
