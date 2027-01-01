import { ModelTurnCallbacks, ModelTurnRequest, ModelTurnResult } from '../interfaces/model-turn.interface';
import type { OrgAiProvider } from '../interfaces/org-ai.interface';
import { runAnthropicTurn } from './anthropic-turn';
import { runOpenAiTurn } from './openai-turn';

/** One model response with tools on the organization's AI provider. The caller runs the tool calls and loops. */
export function runModelTurn(provider: OrgAiProvider, req: ModelTurnRequest, cb: ModelTurnCallbacks): Promise<ModelTurnResult> {
    return provider === 'anthropic' ? runAnthropicTurn(req, cb) : runOpenAiTurn(req, cb);
}
