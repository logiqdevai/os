import type { CallMediaError, CallMediaStatus, CallPeer } from "./messaging-admin.interfaces";

export interface CallMediaState {
    callId: string | null;
    status: CallMediaStatus;
    error: CallMediaError | null;
    muted: boolean;
    camera: boolean;
    localStream: MediaStream | null;
    peers: CallPeer[];
    /** peer_id (or "me") → currently speaking. */
    speaking: Record<string, boolean>;
    /** Start media for a call the member already joined over REST (start / join). */
    connect: (callId: string, options?: { camera?: boolean }) => Promise<void>;
    /** Stop media in this tab (the caller also leaves the call over REST). */
    disconnect: () => void;
    toggleMute: () => void;
    toggleCamera: () => Promise<void>;
}
