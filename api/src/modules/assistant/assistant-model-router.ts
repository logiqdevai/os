import { AssistantHistoryItem, AssistantPart } from './interfaces/assistant.interface';

/**
 * Smart model routing (21): every message starts on the connection's default model (fast and cheap, e.g. gpt-6-luna) and
 * moves to its strong model (e.g. gpt-6.1-terra) for the rest of the message as soon as the work turns out to be hard.
 * Most requests (look something up, create a task) never leave the cheap model; the ones that need it get the strong one.
 */

/** Model steps after which a message counts as a long, multi-step job. */
export const LONG_TASK_STEPS = 6;

/** The member asks to repeat or fix something that did not work. */
const RETRY_TEXT = /\b(try again|retry|again|didn'?t work|did not work|doesn'?t work|does not work|not working|still (failing|broken|wrong)|it failed|failed|wrong|fix it)\b/i;

type ToolCall = Extract<AssistantPart, { type: 'tool_call' }>;

/** Why a message should start on the strong model, or null for the default one. */
export function startOnStrongModel(history: AssistantHistoryItem[], strongModel: string): string | null {
    const lastUser = history.map((h) => h.role).lastIndexOf('user');
    if (lastUser < 0) return null;
    // Resumed after an approval: stay on the model this message already moved to.
    const thisTurn = history.slice(lastUser + 1);
    if (thisTurn.some((h) => h.role === 'assistant' && h.model === strongModel)) return 'continuing on the strong model';
    // Resumed after an approval whose write failed.
    if (thisTurn.some((h) => h.role === 'assistant' && h.parts.some((p) => p.type === 'tool_call' && p.is_error && p.status === 'failed'))) return 'a step failed';
    const text = (history[lastUser] as { text: string }).text;
    // The context line ([Page: … · Today: …]) is app information, not the member's words.
    if (RETRY_TEXT.test(text.replace(/^\[[^\]]*\]\n?/, ''))) return 'the member asked to try again';
    const previousUser = history.slice(0, lastUser).map((h) => h.role).lastIndexOf('user');
    const previousTurn = history.slice(previousUser + 1, lastUser);
    if (previousTurn.some((h) => h.role === 'assistant' && h.parts.some((p) => p.type === 'tool_call' && p.is_error && p.status === 'failed'))) {
        return 'the previous request had a failed step';
    }
    return null;
}

/**
 * Why the rest of the message should run on the strong model after this step, or null to stay. `isComplexTool`: writes
 * with a large input (workflows, invoices with lines, lead conversion) where small models guess inputs.
 */
export function escalateAfterStep(parts: AssistantPart[], step: number, isComplexTool: (name: string) => boolean): string | null {
    const calls = parts.filter((p): p is ToolCall => p.type === 'tool_call');
    if (calls.some((c) => c.is_error && c.status === 'failed')) return 'a step failed';
    for (const c of calls) {
        const names = c.name === 'run_tool' ? [String(c.input.name ?? '')] : c.name === 'find_tools' ? toolNamesIn(c) : [];
        const complex = names.find((n) => n && isComplexTool(n));
        if (complex) return `${complex} needs careful inputs`;
    }
    if (step + 1 >= LONG_TASK_STEPS) return 'a long multi-step task';
    return null;
}

/** Tool names a find_tools call asked for or got back. */
function toolNamesIn(call: ToolCall): string[] {
    const asked = Array.isArray(call.input.names) ? (call.input.names as unknown[]).map(String) : [];
    const found = [...String(call.result ?? '').matchAll(/"name":"([a-z0-9_]+)"/g)].map((m) => m[1]);
    return [...asked, ...found];
}
