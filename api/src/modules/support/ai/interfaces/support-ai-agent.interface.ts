export type HandoverReason = 'customer_request' | 'max_turns' | 'low_confidence' | 'no_grounding' | 'ai_unparseable' | 'agent_took_over' | 'agent_replied';

export interface GroundingArticle {
    id: string;
    title: string;
    slug: string;
    summary: string | null;
    body: string;
    url: string;
}
