import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type {
    BoardAccessRequest, BoardComment, BoardDetail, BoardDirectory, BoardExportResult, BoardImportResult, BoardKind, BoardSettings, BoardShare, BoardShareRole,
    BoardSharing, BoardSpace, BoardSpaceDetail, BoardSummary, BoardTemplates, BoardVersion, BoardVersionPreview, CreateBoardDto, Paginated, RoomJoinResult,
    UpdateBoardDto, BoardGeneralAccess, BoardPrincipalType, BoardRole,
} from "../interfaces/boards.interfaces";

const R = () => ApiRoutes.boards;
type Params = Record<string, unknown>;

/** Every call goes through axios; a failure becomes a readable Error (the API's message when there is one). */
async function call<T>(run: () => Promise<{ data: T }>, fallback: string): Promise<T> {
    try {
        return (await run()).data;
    } catch (error) {
        const e = error as { response?: { status?: number; data?: { message?: string; code?: string } } };
        const err = new Error(e.response?.data?.message ?? fallback) as Error & { status?: number; code?: string; data?: unknown };
        err.status = e.response?.status;
        err.code = e.response?.data?.code;
        err.data = e.response?.data;
        throw err;
    }
}
const get = <T,>(url: string, params?: Params, fallback = "Could not load") => call<T>(() => axiosInstance.get(url, { params }), fallback);
const post = <T,>(url: string, body?: unknown, fallback = "Request failed") => call<T>(() => axiosInstance.post(url, body ?? {}), fallback);
const patch = <T,>(url: string, body: unknown, fallback = "Could not save") => call<T>(() => axiosInstance.patch(url, body), fallback);
const put = <T,>(url: string, body: unknown, fallback = "Could not save") => call<T>(() => axiosInstance.put(url, body), fallback);
const del = <T,>(url: string, fallback = "Could not delete") => call<T>(() => axiosInstance.delete(url), fallback);

// Boards
export const getBoards = (params: Params) => get<Paginated<BoardSummary>>(R().list, params, "Could not load boards");
export const getBoard = (id: string) => get<BoardDetail>(R().detail(id), undefined, "Could not load the board");
export const createBoard = (dto: CreateBoardDto) => post<BoardDetail>(R().list, dto, "Could not create the board");
export const updateBoard = ({ id, ...dto }: UpdateBoardDto & { id: string }) => patch<BoardDetail>(R().detail(id), dto);
export const trashBoard = (id: string) => del<{ id: string }>(R().detail(id), "Could not move the board to the trash");
export const restoreBoard = (id: string) => post<BoardDetail>(R().action(id, "restore"), undefined, "Could not restore the board");
export const purgeBoard = (id: string) => del<{ id: string }>(R().purge(id), "Could not delete the board");
export const duplicateBoard = ({ id, title }: { id: string; title?: string }) => post<BoardDetail>(R().action(id, "duplicate"), { title }, "Could not duplicate the board");
export const transferBoard = ({ id, membership_id }: { id: string; membership_id: string }) => post<BoardDetail>(R().action(id, "transfer"), { membership_id }, "Could not transfer the board");
export const setFavorite = ({ id, favorite }: { id: string; favorite: boolean }) => put<{ is_favorite: boolean }>(R().favorite(id), { favorite });
export const setGeneralAccess = ({ id, ...dto }: { id: string; general_access: BoardGeneralAccess; general_access_role?: BoardRole; general_access_branch_id?: string | null }) =>
    put<BoardDetail>(R().generalAccess(id), dto, "Could not change general access");
export const getTemplates = (kind?: BoardKind) => get<BoardTemplates>(R().templates, { kind }, "Could not load templates");
export const getPreviewSvg = (id: string) => get<string>(R().preview(id), undefined, "Could not load the preview");

// Sharing
export const getShares = (id: string) => get<BoardSharing>(R().shares(id), undefined, "Could not load sharing");
export const addShare = ({ id, ...dto }: { id: string; principal_type: BoardPrincipalType; principal_id: string; role: BoardShareRole; message?: string }) =>
    post<BoardShare>(R().shares(id), dto, "Could not share the board");
export const updateShare = ({ id, shareId, role }: { id: string; shareId: string; role: BoardShareRole }) => patch<BoardShare>(R().share(id, shareId), { role });
export const removeShare = ({ id, shareId }: { id: string; shareId: string }) => del<{ id: string }>(R().share(id, shareId), "Could not remove access");
export const getDirectory = (q?: string) => get<BoardDirectory>(R().directory, { q }, "Could not load people");
export const requestAccess = ({ id, ...dto }: { id: string; role: BoardShareRole; message?: string }) => post<BoardAccessRequest>(R().accessRequests(id), dto, "Could not send the request");
export const getAccessRequests = (id: string) => get<BoardAccessRequest[]>(R().accessRequests(id));
export const decideAccessRequest = ({ id, requestId, approve, role }: { id: string; requestId: string; approve: boolean; role?: BoardShareRole }) =>
    post(R().accessRequest(id, requestId, approve ? "approve" : "decline"), approve ? { role } : {}, "Could not answer the request");

// Content
export const addStickies = ({ id, ...dto }: { id: string; lines?: string; items?: { text: string; color?: string }[]; color?: string; columns?: number }) =>
    post<{ ids: string[]; count: number }>(R().stickies(id), dto, "Could not add sticky notes");
export const addDiagram = ({ id, source }: { id: string; source: string }) => post(R().diagram(id), { source }, "Could not draw the diagram");
export const createPage = ({ id, name }: { id: string; name: string }) => post(R().pages(id), { name }, "Could not add the page");

// Import / export
export const exportBoard = ({ id, format, page, node }: { id: string; format: "FIG" | "SVG"; page?: string; node?: string }) =>
    post<BoardExportResult>(R().exports(id), { format, page, node }, "Could not export the board");
export const downloadExport = async ({ id, format, page, node }: { id: string; format: "FIG" | "SVG"; page?: string; node?: string }) => {
    try {
        const res = await axiosInstance.get(R().exportFile(id), { params: { format, page, node }, responseType: "blob" });
        const disposition = String(res.headers["content-disposition"] ?? "");
        const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? `board.${format.toLowerCase()}`;
        return { blob: res.data as Blob, filename };
    } catch {
        throw new Error("Could not export the board");
    }
};
export const importBoardFile = async ({ file, board_id, space_id }: { file: File; board_id?: string; space_id?: string | null }) => {
    const form = new FormData();
    form.append("file", file);
    if (board_id) form.append("board_id", board_id);
    if (space_id) form.append("space_id", space_id);
    return call<BoardImportResult>(() => axiosInstance.post(R().importUpload, form, { headers: { "Content-Type": "multipart/form-data" } }), "Could not import the file");
};
export const importBoardText = (dto: { format: "MERMAID" | "CSV" | "SVG"; text: string; title?: string; board_id?: string; kind?: BoardKind }) =>
    post<BoardImportResult>(R().imports, dto, "Could not import");

// Comments
export const getComments = (id: string, filter = "all") => get<BoardComment[]>(R().comments(id), { filter }, "Could not load comments");
export const addComment = ({ id, ...dto }: { id: string; body: string; parent_id?: string; node_id?: string; page_key?: string; x?: number; y?: number; mentions?: string[] }) =>
    post<BoardComment>(R().comments(id), dto, "Could not post the comment");
export const editComment = ({ id, commentId, body }: { id: string; commentId: string; body: string }) => patch(R().comment(id, commentId), { body });
export const deleteComment = ({ id, commentId }: { id: string; commentId: string }) => del(R().comment(id, commentId), "Could not delete the comment");
export const resolveComment = ({ id, commentId, resolved }: { id: string; commentId: string; resolved: boolean }) => post(R().commentResolve(id, commentId), { resolved });
export const reactComment = ({ id, commentId, emoji }: { id: string; commentId: string; emoji: string }) => post(R().commentReactions(id, commentId), { emoji });

// Versions
export const getVersions = (id: string) => get<BoardVersion[]>(R().versions(id), undefined, "Could not load versions");
export const createVersion = ({ id, name, description }: { id: string; name: string; description?: string }) => post<BoardVersion>(R().versions(id), { name, description }, "Could not save the version");
export const getVersionPreview = (id: string, versionId: string) => get<BoardVersionPreview>(R().version(id, versionId), undefined, "Could not load the version");
export const restoreVersion = ({ id, versionId }: { id: string; versionId: string }) => post(R().versionRestore(id, versionId), undefined, "Could not restore the version");

// Spaces & settings
export const getSpaces = () => get<BoardSpace[]>(R().spaces.list, undefined, "Could not load spaces");
export const getSpace = (id: string) => get<BoardSpaceDetail>(R().spaces.detail(id), undefined, "Could not load the space");
export const createSpace = (dto: { name: string; description?: string; color?: string; default_role?: BoardRole }) => post<BoardSpaceDetail>(R().spaces.list, { members: [], ...dto }, "Could not create the space");
export const updateSpace = ({ id, ...dto }: { id: string; name?: string; description?: string | null; archived?: boolean }) => patch<BoardSpaceDetail>(R().spaces.detail(id), dto);
export const addSpaceMember = ({ id, ...dto }: { id: string; principal_type: BoardPrincipalType; principal_id: string; role: BoardRole }) => post<BoardSpaceDetail>(R().spaces.members(id), dto, "Could not add the member");
export const removeSpaceMember = ({ id, memberId }: { id: string; memberId: string }) => del<BoardSpaceDetail>(R().spaces.member(id, memberId), "Could not remove the member");
export const getSettings = () => get<BoardSettings>(R().spaces.settings, undefined, "Could not load settings");
export const updateSettings = (dto: Partial<BoardSettings>) => patch<BoardSettings>(R().spaces.settings, dto);

// Live room
export const joinRoom = ({ id, ...dto }: { id: string; connection_id: string; peer_id: string; name?: string; color?: string }) => post<RoomJoinResult>(R().room(id, "join"), dto, "Could not join the board");
export const sendRoomMessages = ({ id, ...dto }: { id: string; connection_id: string; peer_id: string; messages: { ns: string; data: string; to?: string }[] }) =>
    post<{ replies: { ns: string; data: string; from: string }[] }>(R().room(id, "messages"), dto, "Could not sync the board");
/** Sent when the tab closes too: the fetch adapter with keepalive lets the request outlive the page. */
export const leaveRoom = ({ id, ...dto }: { id: string; connection_id: string; peer_id: string }) =>
    call(() => axiosInstance.post(R().room(id, "leave"), dto, { adapter: "fetch", fetchOptions: { keepalive: true } }), "Could not leave");
