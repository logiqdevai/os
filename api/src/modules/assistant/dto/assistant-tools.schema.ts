import { z } from 'zod';
import { ModelToolDefinition, ModelToolInputResult } from '@/integrations/ai/interfaces/model-turn.interface';

const SearchGuideInput = z.object({
    query: z.string().min(1).max(200).describe('What the user wants to do, in plain words, e.g. "invoice a lead".'),
});
const ReadGuideInput = z.object({
    slug: z.string().min(1).max(120).describe('Article slug from search_guide.'),
});
export const FindToolsInput = z.object({
    query: z.string().max(200).optional().describe('What you want to do or read, e.g. "create invoice", "list leads", "convert lead".'),
    names: z.array(z.string().max(120)).max(10).optional().describe('Exact tool names to get the input schema of (from the tool index or the Guide).'),
});
const RunToolInput = z.object({
    name: z.string().min(1).max(120).describe('Exact tool name returned by find_tools.'),
    arguments: z.record(z.string(), z.unknown()).default({}).describe('Arguments matching the tool\'s input schema.'),
});

const SCHEMAS = { search_guide: SearchGuideInput, read_guide_article: ReadGuideInput, find_tools: FindToolsInput, run_tool: RunToolInput } as const;
export type AssistantToolName = keyof typeof SCHEMAS;

const DESCRIPTIONS: Record<AssistantToolName, string> = {
    search_guide: 'Search the Logiqdev OS Guide (product documentation) for how to do something in the app. Use it for every "how do I…" question before answering, and before multi-step tasks. Returns article slugs, titles and summaries.',
    read_guide_article: 'Read one Guide article: exact steps, the screens to link (root-relative paths such as /billing/invoices), the permissions needed and the tools that do the same thing.',
    find_tools: 'Find ACTIONS (tools) that read or change data in the user\'s organization and get their input schemas. Search by what you want to do ("update task", "list deals"), never by a record\'s name: it does not search records. To find a record the user names (a task, deal, company…), run_tool its list/search tool (for example tasks_tasks_list with a search text) and use the id from the result. Only tools the user is allowed to use are returned (tools set to Never are left out); needs_user_approval says whether a run waits for the user.',
    run_tool: 'Run one tool with the user\'s own permissions. Read tools run immediately. Tools that change data (create, update, send, delete…) are shown to the user to approve first, unless the user set the tool to Always allow; the result tells you whether they approved. Tools set to Never are refused.',
};

/** The assistant's four tools as JSON Schema (stable for the whole conversation, so the prompt cache keeps working). */
export const ASSISTANT_TOOLS: ModelToolDefinition[] = (Object.keys(SCHEMAS) as AssistantToolName[]).map((name) => {
    const schema = z.toJSONSchema(SCHEMAS[name], { unrepresentable: 'any' }) as Record<string, unknown>;
    delete schema.$schema;
    return { name, description: DESCRIPTIONS[name], input_schema: schema };
});

/** Validate a tool input from the model; the reason goes back to the model when it does not match the schema. */
export function parseAssistantToolInput(name: string, input: unknown): ModelToolInputResult {
    const schema = SCHEMAS[name as AssistantToolName];
    if (!schema) return { ok: false, error: `Unknown tool ${name}. Use search_guide, read_guide_article, find_tools or run_tool.` };
    const parsed = schema.safeParse(input ?? {});
    return parsed.success ? { ok: true, input: parsed.data as Record<string, unknown> } : { ok: false, error: z.prettifyError(parsed.error) };
}
