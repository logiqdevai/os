/**
 * TypeSafe Jev (https://docs.typesafe.ai): a classifier, not a text model. One endpoint, POST /v1/systemone, takes a `state`
 * (the text to judge) and named, typed questions, and returns typed answers with probabilities:
 * - `noul`   yes / no → `noul` (0–1, how true the statement is)
 * - `choice` one of the named options → `choice`, `confidence`, `probabilities`
 * - `score`  an ordered scale → `score` (0…n-1, probability-weighted), `confidence`, `probabilities`
 * Only input tokens are billed. The organization's own key (Admin → Integrations, provider TYPESAFE) is used, never an .env key.
 */
export type TypesafeQuestion =
    | { type: 'noul'; instructions: string; criteria?: { true: string; false: string } }
    | { type: 'choice'; instructions: string; criteria: Record<string, string> }
    | { type: 'score'; instructions: string; criteria: string[] };

export type TypesafeAnswer =
    | { type: 'noul'; noul: number }
    | { type: 'choice'; choice: string; confidence: number; probabilities: Record<string, number> }
    | { type: 'score'; score: number; confidence: number; probabilities: Record<string, number> };

export type TypesafeResult =
    | { available: true; answers: Record<string, TypesafeAnswer>; model: string; input_tokens: number; latency_ms: number }
    | { available: false; reason: 'not_configured' | 'unreadable' | 'spend_limit' | 'provider_error'; message: string };

export interface TypesafeConnection {
    id: string;
    apiKey: string;
    model: string;
    usage_limits: { monthly_spend_limit_usd?: number | null } | null;
}
