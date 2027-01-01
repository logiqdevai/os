import type { AssistantMessage, AssistantToolCallPart } from "@/features/assistant/interfaces/assistant.interfaces";

/** Tildes, so that code fences inside a result do not end the block. */
const block = (text: string, lang = "") => `~~~~${lang}\n${text}\n~~~~`;

function toolCall(call: AssistantToolCallPart): string {
    const args = call.name === "run_tool" ? call.input.arguments : call.input;
    return [
        `**Tool:** ${call.target_tool ?? call.name} (${call.status.replace(/_/g, " ")})`,
        args && Object.keys(args).length > 0 ? block(JSON.stringify(args, null, 2), "json") : "",
        call.result ? `Result:\n\n${block(call.result)}` : "",
    ]
        .filter(Boolean)
        .join("\n\n");
}

/** The whole chat (prompts, answers, tool calls with their results) as one Markdown document. */
export function chatToMarkdown(messages: AssistantMessage[], title?: string | null): string {
    const turns = messages.map((m) => {
        const body = m.parts.map((p) => (p.type === "text" ? p.text.trim() : toolCall(p)));
        if (m.error) body.push(`**Error:** ${m.error}`);
        return [`## ${m.role === "USER" ? "Prompt" : "Result"}`, ...body].filter(Boolean).join("\n\n");
    });
    return [`# ${title || "AI assistant chat"}`, ...turns].join("\n\n") + "\n";
}
