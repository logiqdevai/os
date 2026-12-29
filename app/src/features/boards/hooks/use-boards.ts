import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { STALE } from "@/lib/query/stale";
import * as service from "../services/boards.services";
import type { BoardDetail, BoardKind } from "../interfaces/boards.interfaces";

export const BOARDS_KEY = ["boards"] as const;
const KEY = BOARDS_KEY;
type Params = Record<string, unknown>;

export const boardKey = (id: string | undefined) => [...KEY, "board", id] as const;
export const commentsKey = (id: string) => [...KEY, "board", id, "comments"] as const;
export const versionsKey = (id: string) => [...KEY, "board", id, "versions"] as const;
export const sharesKey = (id: string) => [...KEY, "board", id, "shares"] as const;

/** Boards mutation: refreshes the boards cache when it settles; failures are toasted by the global MutationCache. */
function mutation<TVars, TData>(fn: (v: TVars) => Promise<TData>, errorTitle: string, errorToast = true) {
    return () => {
        const qc = useQueryClient();
        return useMutation({ mutationFn: fn, meta: { errorTitle, errorToast }, onSettled: () => qc.invalidateQueries({ queryKey: KEY }) });
    };
}

export const useBoards = (params: Params) => useQuery({ queryKey: [...KEY, "list", params], queryFn: () => service.getBoards(params), placeholderData: keepPreviousData });
export const useBoard = (id: string | undefined) => useQuery({
    queryKey: boardKey(id), queryFn: () => service.getBoard(id as string), enabled: !!id,
    retry: (count, error) => ![403, 404].includes((error as { status?: number }).status ?? 0) && count < 2,
});
export const useBoardTemplates = (kind?: BoardKind, enabled = true) => useQuery({ queryKey: [...KEY, "templates", kind ?? "all"], queryFn: () => service.getTemplates(kind), enabled, staleTime: STALE.config });
export const useCreateBoard = mutation(service.createBoard, "Could not create the board");
export const useTrashBoard = mutation(service.trashBoard, "Could not move the board to the trash");
export const useRestoreBoard = mutation(service.restoreBoard, "Could not restore the board");
export const usePurgeBoard = mutation(service.purgeBoard, "Could not delete the board");
export const useDuplicateBoard = mutation(service.duplicateBoard, "Could not duplicate the board");
export const useTransferBoard = mutation(service.transferBoard, "Could not transfer the board");
export const useSetGeneralAccess = mutation(service.setGeneralAccess, "Could not change general access");

/** Metadata edits write the returned board into its cache (title, kind, owner settings). */
export const useUpdateBoard = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: service.updateBoard,
        meta: { errorTitle: "Could not save the board" },
        onSuccess: (board: BoardDetail) => qc.setQueryData(boardKey(board.id), board),
        onSettled: () => qc.invalidateQueries({ queryKey: [...KEY, "list"] }),
    });
};

export const useToggleFavorite = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: service.setFavorite,
        meta: { errorTitle: "Could not update favorites" },
        onMutate: ({ id, favorite }) => {
            qc.setQueryData<BoardDetail>(boardKey(id), (b) => (b ? { ...b, is_favorite: favorite } : b));
        },
        onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
    });
};

// Sharing
export const useBoardShares = (id: string, enabled = true) => useQuery({ queryKey: sharesKey(id), queryFn: () => service.getShares(id), enabled });
export const useBoardAccessRequests = (id: string, enabled = true) => useQuery({ queryKey: [...sharesKey(id), "requests"], queryFn: () => service.getAccessRequests(id), enabled });
export const useBoardDirectory = (q: string, enabled = true) => useQuery({ queryKey: [...KEY, "directory", q], queryFn: () => service.getDirectory(q || undefined), enabled, staleTime: STALE.options, placeholderData: keepPreviousData });
export const useAddShare = mutation(service.addShare, "Could not share the board");
export const useUpdateShare = mutation(service.updateShare, "Could not change access");
export const useRemoveShare = mutation(service.removeShare, "Could not remove access");
export const useDecideAccessRequest = mutation(service.decideAccessRequest, "Could not answer the request");
export const useRequestAccess = () => useMutation({ mutationFn: service.requestAccess, meta: { errorTitle: "Could not send the request" } });

// Content
export const useAddStickies = () => useMutation({ mutationFn: service.addStickies, meta: { errorTitle: "Could not add sticky notes" } });
export const useAddDiagram = () => useMutation({ mutationFn: service.addDiagram, meta: { errorTitle: "Could not draw the diagram" } });

// Import / export
export const useExportBoard = () => useMutation({ mutationFn: service.downloadExport, meta: { errorTitle: "Could not export the board" } });
export const useImportBoardFile = mutation(service.importBoardFile, "Could not import the file");
export const useImportBoardText = mutation(service.importBoardText, "Could not import");

// Comments
export const useBoardComments = (id: string, filter: string, enabled = true) => useQuery({ queryKey: [...commentsKey(id), filter], queryFn: () => service.getComments(id, filter), enabled });
function commentMutation<TVars extends { id: string }, TData>(fn: (v: TVars) => Promise<TData>, errorTitle: string) {
    return () => {
        const qc = useQueryClient();
        return useMutation({ mutationFn: fn, meta: { errorTitle }, onSettled: (_d, _e, v) => qc.invalidateQueries({ queryKey: commentsKey(v.id) }) });
    };
}
export const useAddComment = commentMutation(service.addComment, "Could not post the comment");
export const useEditComment = commentMutation(service.editComment, "Could not edit the comment");
export const useDeleteComment = commentMutation(service.deleteComment, "Could not delete the comment");
export const useResolveComment = commentMutation(service.resolveComment, "Could not resolve the thread");
export const useReactComment = commentMutation(service.reactComment, "Could not react");

// Versions
export const useBoardVersions = (id: string, enabled = true) => useQuery({ queryKey: versionsKey(id), queryFn: () => service.getVersions(id), enabled });
export const useVersionPreview = (id: string, versionId: string | null) => useQuery({ queryKey: [...versionsKey(id), versionId], queryFn: () => service.getVersionPreview(id, versionId as string), enabled: !!versionId });
export const useCreateVersion = () => {
    const qc = useQueryClient();
    return useMutation({ mutationFn: service.createVersion, meta: { errorTitle: "Could not save the version" }, onSettled: (_d, _e, v) => qc.invalidateQueries({ queryKey: versionsKey(v.id) }) });
};
export const useRestoreVersion = () => {
    const qc = useQueryClient();
    return useMutation({ mutationFn: service.restoreVersion, meta: { errorTitle: "Could not restore the version" }, onSettled: (_d, _e, v) => qc.invalidateQueries({ queryKey: boardKey(v.id) }) });
};

// Spaces & settings
export const useBoardSpaces = () => useQuery({ queryKey: [...KEY, "spaces"], queryFn: service.getSpaces });
export const useBoardSpace = (id: string | undefined) => useQuery({ queryKey: [...KEY, "space", id], queryFn: () => service.getSpace(id as string), enabled: !!id });
export const useCreateBoardSpace = mutation(service.createSpace, "Could not create the space");
export const useUpdateBoardSpace = mutation(service.updateSpace, "Could not save the space");
export const useAddSpaceMember = mutation(service.addSpaceMember, "Could not add the member");
export const useRemoveSpaceMember = mutation(service.removeSpaceMember, "Could not remove the member");
export const useBoardSettings = () => useQuery({ queryKey: [...KEY, "settings"], queryFn: service.getSettings, staleTime: STALE.config });
export const useUpdateBoardSettings = () => {
    const qc = useQueryClient();
    return useMutation({ mutationFn: service.updateSettings, meta: { errorTitle: "Could not save settings", errorToast: false }, onSuccess: (s) => qc.setQueryData([...KEY, "settings"], s) });
};
