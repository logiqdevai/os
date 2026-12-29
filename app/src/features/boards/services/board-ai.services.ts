import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type {
    BoardAiAnswer, BoardAiAskDto, BoardAiGenerateDto, BoardAiGenerateResult, BoardAiLintDto, BoardAiLintFixDto, BoardAiLintFixResult, BoardAiLintResult,
    BoardAiSummarizeDto, BoardAiSummary,
} from "../interfaces/board-ai.interfaces";

/** A failure becomes a readable Error with the API's message, status and code (e.g. `ai_not_connected`). */
async function post<T>(url: string, body: unknown, fallback: string): Promise<T> {
    try {
        return (await axiosInstance.post<T>(url, body, { timeout: 180_000 })).data;
    } catch (error) {
        const e = error as { response?: { status?: number; data?: { message?: string; code?: string } } };
        const err = new Error(e.response?.data?.message ?? fallback) as Error & { status?: number; code?: string; data?: unknown };
        err.status = e.response?.status;
        err.code = e.response?.data?.code;
        err.data = e.response?.data;
        throw err;
    }
}

const route = (id: string, action: Parameters<typeof ApiRoutes.boards.ai>[1]) => ApiRoutes.boards.ai(id, action);

export const generateWithAi = ({ id, ...dto }: BoardAiGenerateDto & { id: string }) =>
    post<BoardAiGenerateResult>(route(id, "generate"), dto, "AI could not generate this");
export const summarizeWithAi = ({ id, ...dto }: BoardAiSummarizeDto & { id: string }) =>
    post<BoardAiSummary>(route(id, "summarize"), dto, "AI could not summarize the board");
export const lintBoard = ({ id, ...dto }: BoardAiLintDto & { id: string }) =>
    post<BoardAiLintResult>(route(id, "lint"), dto, "Could not check the design");
export const fixBoardLint = ({ id, ...dto }: BoardAiLintFixDto & { id: string }) =>
    post<BoardAiLintFixResult>(route(id, "lint/fix"), dto, "Could not apply the fixes");
export const askBoardAi = ({ id, ...dto }: BoardAiAskDto & { id: string }) =>
    post<BoardAiAnswer>(route(id, "ask"), dto, "AI could not answer");
