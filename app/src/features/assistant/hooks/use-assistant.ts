import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as s from "../services/assistant.services";
import type { AssistantMessage, AssistantStreamEvent } from "../interfaces/assistant.interfaces";
import { invalidateMcpToolPermissions } from "@/features/admin/mcp-tool-permissions/hooks/use-mcp-tool-permissions";

const KEY = ["assistant"] as const;

export const useAssistantStatus = (enabled: boolean) => useQuery({ queryKey: [...KEY, "status"], queryFn: s.getAssistantStatus, enabled, staleTime: 60_000 });
export const useAssistantConversations = (enabled: boolean) => useQuery({ queryKey: [...KEY, "conversations"], queryFn: s.getAssistantConversations, enabled });
export const useDeleteAssistantConversation = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: s.deleteAssistantConversation,
        meta: { errorTitle: "Could not delete the chat" },
        onSuccess: () => qc.invalidateQueries({ queryKey: [...KEY, "conversations"] }),
    });
};

/**
 * One chat: loads its messages, sends new ones and approval decisions, and applies the streamed events
 * (new messages, text deltas, tool-card updates) as they arrive.
 */
export function useAssistantChat(conversationId: string | null, onConversation: (id: string) => void) {
    const qc = useQueryClient();
    const [messages, setMessages] = useState<AssistantMessage[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const abort = useRef<AbortController | null>(null);
    /** The chat the stream belongs to (a new chat gets its id from the first event). */
    const current = useRef<string | null>(conversationId);

    useEffect(() => {
        if (current.current === conversationId && messages.length) return; // the id just arrived from our own stream
        current.current = conversationId;
        abort.current?.abort();
        setError(null);
        if (!conversationId) {
            setMessages([]);
            return;
        }
        let live = true;
        setLoading(true);
        s.getAssistantConversation(conversationId)
            .then((c) => live && setMessages(c.messages))
            .catch(() => live && setError("Could not load this chat."))
            .finally(() => live && setLoading(false));
        return () => {
            live = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [conversationId]);

    useEffect(() => () => abort.current?.abort(), []);

    const apply = useCallback(
        (e: AssistantStreamEvent) => {
            switch (e.event) {
                case "conversation":
                    if (current.current !== e.data.id) {
                        current.current = e.data.id;
                        onConversation(e.data.id);
                    }
                    break;
                case "message.created":
                    setMessages((list) => [...list.filter((m) => !m.id.startsWith("local-")), e.data.message]);
                    break;
                case "message.updated":
                    setMessages((list) => list.map((m) => (m.id === e.data.message.id ? e.data.message : m)));
                    break;
                case "text.delta":
                    setMessages((list) =>
                        list.map((m) => {
                            if (m.id !== e.data.message_id) return m;
                            const parts = [...m.parts];
                            const last = parts[parts.length - 1];
                            if (last?.type === "text") parts[parts.length - 1] = { ...last, text: last.text + e.data.text };
                            else parts.push({ type: "text", text: e.data.text });
                            return { ...m, parts };
                        })
                    );
                    break;
                case "text.reset":
                    setMessages((list) => list.map((m) => (m.id === e.data.message_id ? { ...m, parts: [] } : m)));
                    break;
                case "error":
                    setError(e.data.message);
                    break;
                case "done":
                    break;
            }
        },
        [onConversation]
    );

    const run = useCallback(
        async (fn: (signal: AbortSignal) => Promise<void>) => {
            abort.current?.abort();
            const controller = new AbortController();
            abort.current = controller;
            setBusy(true);
            setError(null);
            try {
                await fn(controller.signal);
            } catch (err) {
                if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "The assistant could not answer.");
            } finally {
                if (abort.current === controller) setBusy(false);
                qc.invalidateQueries({ queryKey: [...KEY, "conversations"] });
            }
        },
        [qc]
    );

    const send = useCallback(
        (text: string, page: { path: string; title: string | null } | null) => {
            // Shown at once; replaced by the saved message when the server confirms it.
            const local: AssistantMessage = { id: `local-${Date.now()}`, role: "USER", status: "COMPLETE", parts: [{ type: "text", text }], page, error: null, model: null, created_at: new Date().toISOString() };
            setMessages((list) => [...list, local]);
            return run((signal) => s.sendAssistantMessage({ conversation_id: current.current, text, page }, apply, signal));
        },
        [apply, run]
    );

    const decide = useCallback(
        (messageId: string, callId: string, decision: "approve" | "reject", alwaysAllow?: boolean) => {
            if (!current.current) return;
            const id = current.current;
            return run(async (signal) => {
                await s.decideAssistantAction(id, { message_id: messageId, call_id: callId, decision, ...(alwaysAllow && { always_allow: true }) }, apply, signal);
                // "Always allow" saved the member's MCP tool permission (all their agents).
                if (alwaysAllow) invalidateMcpToolPermissions(qc);
            });
        },
        [apply, run, qc]
    );

    const stop = useCallback(() => {
        abort.current?.abort();
        setBusy(false);
    }, []);

    return { messages, busy, loading, error, send, decide, stop };
}
