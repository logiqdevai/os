import { useMutation } from "@tanstack/react-query";
import * as service from "../services/board-ai.services";

/**
 * 21 §14 — AI on boards. Results arrive on the canvas through the live room (no cache to refresh); the mutation result
 * carries the new root node id to select / zoom to. Failures are toasted by the global MutationCache; the error's `code`
 * (e.g. `ai_not_connected`) lets the UI show a "Connect an AI provider" hint as well.
 */
export const useBoardAiGenerate = () => useMutation({ mutationFn: service.generateWithAi, meta: { errorTitle: "AI could not generate this" } });
export const useBoardAiSummarize = () => useMutation({ mutationFn: service.summarizeWithAi, meta: { errorTitle: "AI could not summarize the board" } });
export const useBoardLint = () => useMutation({ mutationFn: service.lintBoard, meta: { errorTitle: "Could not check the design" } });
export const useBoardLintFix = () => useMutation({ mutationFn: service.fixBoardLint, meta: { errorTitle: "Could not apply the fixes" } });
export const useBoardAiAsk = () => useMutation({ mutationFn: service.askBoardAi, meta: { errorTitle: "AI could not answer" } });
