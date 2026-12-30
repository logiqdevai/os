import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as service from "../services/board-collab.services";
import { BOARDS_KEY } from "./use-boards";

type Part = "reviews" | "frames" | "votes" | "facilitation" | "libraries";
export const collabKey = (id: string, part: Part | "updates" | "publishable") => [...BOARDS_KEY, "board", id, "collab", part] as const;

/** Refetch a part when another tab / person / agent changed it (SSE `boards.board.changed`, re-dispatched by the editor). */
export function useCollabLiveRefresh(id: string) {
    const qc = useQueryClient();
    useEffect(() => {
        const on = (e: Event) => {
            const d = (e as CustomEvent<{ board_id: string; kind: string }>).detail;
            if (d.board_id !== id) return;
            qc.invalidateQueries({ queryKey: [...BOARDS_KEY, "board", id, "collab", d.kind] });
            if (d.kind === "libraries") qc.invalidateQueries({ queryKey: collabKey(id, "updates") });
        };
        window.addEventListener("board:collab", on);
        return () => window.removeEventListener("board:collab", on);
    }, [id, qc]);
}

function collabMutation<V extends { id: string }, D>(fn: (v: V) => Promise<D>, parts: Part[], errorTitle: string) {
    return () => {
        const qc = useQueryClient();
        return useMutation({
            mutationFn: fn, meta: { errorTitle },
            onSettled: (_d, _e, v) => {
                for (const p of parts) qc.invalidateQueries({ queryKey: collabKey(v.id, p) });
                if (parts.includes("libraries")) qc.invalidateQueries({ queryKey: collabKey(v.id, "updates") });
            },
        });
    };
}

export const useBoardReviews = (id: string, enabled = true) => useQuery({ queryKey: collabKey(id, "reviews"), queryFn: () => service.getReviews(id), enabled });
export const useCreateReview = collabMutation(service.createReview, ["reviews", "frames"], "Could not request the review");
export const useDecideReview = collabMutation(service.decideReview, ["reviews"], "Could not save the decision");
export const useCancelReview = collabMutation(service.cancelReview, ["reviews"], "Could not cancel the review");

export const useBoardFrameStatuses = (id: string, enabled = true) => useQuery({ queryKey: collabKey(id, "frames"), queryFn: () => service.getFrameStatuses(id), enabled });
export const useSetFrameStatus = collabMutation(service.setFrameStatus, ["frames"], "Could not change the frame status");

export const useBoardLibraries = (id: string, enabled = true) => useQuery({ queryKey: collabKey(id, "libraries"), queryFn: () => service.getLibraries(id), enabled });
export const useBoardPublishable = (id: string, enabled = true) => useQuery({ queryKey: collabKey(id, "publishable"), queryFn: () => service.getPublishable(id), enabled });
export const useBoardLibraryUpdates = (id: string, enabled = true) => useQuery({ queryKey: collabKey(id, "updates"), queryFn: () => service.getLibraryUpdates(id), enabled });
export const usePublishLibrary = collabMutation(service.publishLibrary, ["libraries"], "Could not publish the library");
export const useSetLibraryUse = collabMutation(service.setLibraryUse, ["libraries"], "Could not change the board's libraries");
/** Archive / restore the board's own library; the publish dialog and the library lists refresh. */
export const useSetLibraryArchived = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: service.setLibraryArchived, meta: { errorTitle: "Could not change the library" },
        onSettled: () => qc.invalidateQueries({ queryKey: [...BOARDS_KEY, "board"], predicate: (q) => q.queryKey.includes("collab") }),
    });
};
export const useInsertFromLibrary = collabMutation(service.insertFromLibrary, [], "Could not insert from the library");
export const useAcceptLibraryUpdate = collabMutation(service.acceptLibraryUpdate, ["libraries"], "Could not accept the update");

export const useBoardVotes = (id: string, enabled = true) => useQuery({ queryKey: collabKey(id, "votes"), queryFn: () => service.getVotes(id), enabled });
export const useStartVote = collabMutation(service.startVote, ["votes"], "Could not start the vote");
export const useCastVote = collabMutation(service.castVote, ["votes"], "Could not vote");
export const useCloseVote = collabMutation(service.closeVote, ["votes"], "Could not end the vote");

export const useBoardFacilitation = (id: string, enabled = true) => useQuery({ queryKey: collabKey(id, "facilitation"), queryFn: () => service.getFacilitation(id), enabled });
export function useSetFacilitation() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: service.setFacilitation, meta: { errorTitle: "Could not change facilitation" },
        onSuccess: (data, v) => qc.setQueryData(collabKey(v.id, "facilitation"), data),
    });
}
