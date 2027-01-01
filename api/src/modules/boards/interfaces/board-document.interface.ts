/** Collaboration state outside the document (21 §5, §7): open tabs refetch just that part. */
export type BoardCollabPart = 'reviews' | 'frames' | 'votes' | 'facilitation' | 'libraries';

export interface CachedState {
    state: Uint8Array;
    upto: bigint;
    snapshotId: string | null;
    touched: number;
}

export interface RoomMessage {
    ns: string;
    /** base64 */
    data: string;
    /** Target peer (connection id); omitted = everyone in the room. */
    to?: string;
}

/**
 * 21 §9 — a board's live document: storage (append-only updates + compacted snapshots), the room relay over the
 * shared realtime layer, server-side edits through the headless engine, checkpoints and the derived index.
 *
 * The server is authoritative: every client update passes through `relay()`, which checks the connection's board
 * role, validates the update, appends it and only then broadcasts it to the room.
 */
/** One browser tab in a board room (presence shown to the others). */
export interface RoomTab { peer_id: string; name: string | null; color: string | null }
