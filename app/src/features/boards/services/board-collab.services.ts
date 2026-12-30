import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type {
    BoardFacilitation, BoardFacilitationDto, BoardFrameStatus, BoardLibrary, BoardLibraryUpdate, BoardPublishable, BoardReview, BoardReviewDecisionDto, BoardVoteSession,
    CreateBoardReviewDto, SetBoardFrameStatusDto, StartBoardVoteDto,
} from "../interfaces/board-collab.interfaces";

const R = ApiRoutes.boards.collab;

/** Turn API failures into an Error with the server's message and code (toasted by the MutationCache). */
async function call<T>(p: Promise<{ data: T }>, fallback: string): Promise<T> {
    try {
        return (await p).data;
    } catch (error) {
        const e = error as { response?: { status?: number; data?: { message?: string; code?: string } } };
        const err = new Error(e.response?.data?.message ?? fallback) as Error & { status?: number; code?: string };
        err.status = e.response?.status;
        err.code = e.response?.data?.code;
        throw err;
    }
}

export const getReviews = (id: string) => call(axiosInstance.get<BoardReview[]>(R.reviews(id)), "Could not load reviews");
export const createReview = ({ id, ...dto }: CreateBoardReviewDto & { id: string }) => call(axiosInstance.post<{ id: string }>(R.reviews(id), dto), "Could not request the review");
export const decideReview = ({ id, reviewId, ...dto }: BoardReviewDecisionDto & { id: string; reviewId: string }) => call(axiosInstance.post(R.reviewDecisions(id, reviewId), dto), "Could not save the decision");
export const cancelReview = ({ id, reviewId }: { id: string; reviewId: string }) => call(axiosInstance.post(R.reviewCancel(id, reviewId)), "Could not cancel the review");

export const getFrameStatuses = (id: string) => call(axiosInstance.get<BoardFrameStatus[]>(R.frames(id)), "Could not load frame statuses");
export const setFrameStatus = ({ id, node_id, ...dto }: SetBoardFrameStatusDto & { id: string; node_id: string }) => call(axiosInstance.patch(R.frameStatus(id, node_id), dto), "Could not change the frame status");

export const getLibraries = (id: string) => call(axiosInstance.get<BoardLibrary[]>(R.boardLibraries(id)), "Could not load libraries");
export const getPublishable = (id: string) => call(axiosInstance.get<BoardPublishable>(R.publishable(id)), "Could not load what this board can publish");
/** Archive or restore the library published from board `id` (boards.libraries.manage + Editor). */
export const setLibraryArchived = ({ libraryId, archived }: { id: string; libraryId: string; archived: boolean }) =>
    call(axiosInstance.post<{ ok: true }>(R.libraryArchive(libraryId, archived ? "archive" : "restore")), archived ? "Could not archive the library" : "Could not restore the library");
export const publishLibrary = ({ id, ...dto }: { id: string; name?: string; description?: string; notes?: string }) =>
    call(axiosInstance.post<{ library_id: string; version: number }>(R.publish(id), dto, { timeout: 120_000 }), "Could not publish the library");
export const setLibraryUse = ({ id, libraryId, use }: { id: string; libraryId: string; use: boolean }) =>
    call(use ? axiosInstance.put(R.subscription(id, libraryId)) : axiosInstance.delete(R.subscription(id, libraryId)), "Could not change the board's libraries");
export const insertFromLibrary = ({ id, libraryId, ...dto }: { id: string; libraryId: string; asset_keys: string[]; page_key?: string; x?: number; y?: number }) =>
    call(axiosInstance.post<{ instance_ids: string[]; styles: number; variables: number }>(R.insert(id, libraryId), dto, { timeout: 120_000 }), "Could not insert from the library");
export const getLibraryUpdates = (id: string) => call(axiosInstance.get<BoardLibraryUpdate[]>(R.updates(id)), "Could not load library updates");
export const acceptLibraryUpdate = ({ id, libraryId, asset_keys }: { id: string; libraryId: string; asset_keys?: string[] }) =>
    call(axiosInstance.post(R.acceptUpdate(id, libraryId), { asset_keys }, { timeout: 120_000 }), "Could not accept the update");

export const getVotes = (id: string) => call(axiosInstance.get<BoardVoteSession[]>(R.votes(id)), "Could not load votes");
export const startVote = ({ id, ...dto }: StartBoardVoteDto & { id: string }) => call(axiosInstance.post<{ id: string }>(R.votes(id), dto), "Could not start the vote");
export const castVote = ({ id, sessionId, node_id, delta }: { id: string; sessionId: string; node_id: string; delta: 1 | -1 }) => call(axiosInstance.post(R.voteAction(id, sessionId, "cast"), { node_id, delta }), "Could not vote");
export const closeVote = ({ id, sessionId }: { id: string; sessionId: string }) => call(axiosInstance.post(R.voteAction(id, sessionId, "close")), "Could not end the vote");

export const getFacilitation = (id: string) => call(axiosInstance.get<BoardFacilitation>(R.facilitation(id)), "Could not load facilitation");
export const setFacilitation = ({ id, ...dto }: BoardFacilitationDto & { id: string }) => call(axiosInstance.patch<BoardFacilitation>(R.facilitation(id), dto), "Could not change facilitation");
