import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import { environments } from "@/config/environments";
import { getAuthStoreState } from "@/stores/auth";
import type { AssistantConversation, AssistantConversationSummary, AssistantStatus, AssistantStreamEvent } from "../interfaces/assistant.interfaces";

const R = ApiRoutes.assistant;

export const getAssistantStatus = async (): Promise<AssistantStatus> => (await axiosInstance.get(R.status)).data;
export const getAssistantConversations = async (): Promise<{ items: AssistantConversationSummary[] }> => (await axiosInstance.get(R.conversations, { params: { limit: 50 } })).data;
export const getAssistantConversation = async (id: string): Promise<AssistantConversation> => (await axiosInstance.get(R.conversation(id))).data;
export const deleteAssistantConversation = async (id: string) => (await axiosInstance.delete(R.conversation(id))).data;

export class AssistantRequestError extends Error {
    readonly status: number;
    readonly code?: string;
    constructor(message: string, status: number, code?: string) {
        super(message);
        this.status = status;
        this.code = code;
    }
}

/**
 * POST a turn and read its server-sent events (fetch, because EventSource cannot POST or send the bearer token).
 * Resolves when the stream ends; aborting the signal stops the answer on the server too.
 */
async function streamTurn(path: string, body: unknown, onEvent: (e: AssistantStreamEvent) => void, signal: AbortSignal) {
    const auth = getAuthStoreState();
    const res = await fetch(`${environments.API_URL.replace(/\/$/, "")}${path}`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Accept: "text/event-stream",
            "X-Lq-Client": "web-app",
            ...(auth.access_token && { Authorization: `Bearer ${auth.access_token}` }),
            ...(auth.organization_id && { "X-Organization-Id": auth.organization_id }),
        },
        body: JSON.stringify(body),
        signal,
    });
    if (!res.ok || !res.body) {
        const err = await res.json().catch(() => null) as { message?: string | string[]; code?: string } | null;
        const message = Array.isArray(err?.message) ? err.message.join(", ") : err?.message;
        throw new AssistantRequestError(message ?? "The assistant could not answer.", res.status, err?.code);
    }
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        let at: number;
        while ((at = buffer.indexOf("\n\n")) >= 0) {
            const chunk = buffer.slice(0, at);
            buffer = buffer.slice(at + 2);
            let event = "message";
            const data: string[] = [];
            for (const line of chunk.split("\n")) {
                if (line.startsWith("event:")) event = line.slice(6).trim();
                else if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
            }
            if (!data.length) continue; // comment / ping
            try {
                onEvent({ event, data: JSON.parse(data.join("\n")) } as AssistantStreamEvent);
            } catch {
                /* malformed event: skip */
            }
        }
    }
}

export const sendAssistantMessage = (body: { conversation_id: string | null; text: string; page: { path: string; title: string | null } | null }, onEvent: (e: AssistantStreamEvent) => void, signal: AbortSignal) =>
    streamTurn(R.messages, body, onEvent, signal);

export const decideAssistantAction = (conversationId: string, body: { message_id: string; call_id: string; decision: "approve" | "reject"; always_allow?: boolean }, onEvent: (e: AssistantStreamEvent) => void, signal: AbortSignal) =>
    streamTurn(R.approvals(conversationId), body, onEvent, signal);
