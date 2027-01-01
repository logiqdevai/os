import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useSessionData } from "@/features/session/hooks/use-session";
import { useDirectory, useOnlinePresence } from "@/features/messaging/hooks/use-messaging";
import { useMessagingRealtime, type MessagingRealtimeState } from "@/features/messaging/hooks/use-messaging-realtime";
import { useCallMedia } from "@/features/messaging/hooks/use-call-media";
import type { DirectoryMember, PresenceState } from "@/features/messaging/interfaces/messaging.interfaces";
import { E2EEProvider } from "./encryption/e2ee-context";
import { EncryptionDialog } from "./encryption/encryption-dialog";
import type { CallMediaState } from "@/features/messaging/interfaces/messaging-calls.interfaces";

interface MessagingContextValue extends MessagingRealtimeState {
    myMembershipId: string | undefined;
    directory: DirectoryMember[];
    presenceOf: (membershipId: string | null | undefined) => PresenceState;
    /** In-app audio / camera of the huddle you are in (survives navigation inside Messages). */
    call: CallMediaState;
}

const MessagingContext = createContext<MessagingContextValue | null>(null);

/** Realtime (shared stream) + directory + presence + call media for the whole Messages app. */
export function MessagingProvider({ children }: { children: ReactNode }) {
    const session = useSessionData();
    const myMembershipId = session?.active_organization?.membership_id;
    const live = useMessagingRealtime(myMembershipId);
    const call = useCallMedia();
    const directory = useDirectory();
    const online = useOnlinePresence(live.connected);

    const value = useMemo<MessagingContextValue>(() => {
        const base = new Map<string, PresenceState>();
        // The online list (everyone with a live connection) is authoritative once loaded; the directory snapshot is only the first paint.
        if (!online.data) for (const m of directory.data?.data ?? []) base.set(m.membership_id, m.presence.state);
        for (const p of online.data?.data ?? []) base.set(p.membership_id, p.state);
        for (const [id, p] of Object.entries(live.presence)) base.set(id, p.state);
        return {
            ...live,
            call,
            myMembershipId,
            directory: directory.data?.data ?? [],
            presenceOf: (id) => (id ? base.get(id) ?? "OFFLINE" : "OFFLINE"),
        };
    }, [live, call, myMembershipId, directory.data, online.data]);

    return (
        <MessagingContext.Provider value={value}>
            {/* 12 §56 — end-to-end encryption keys of this device. */}
            <E2EEProvider>
                {children}
                <EncryptionDialog />
            </E2EEProvider>
        </MessagingContext.Provider>
    );
}

export function useMessaging() {
    const ctx = useContext(MessagingContext);
    if (!ctx) throw new Error("useMessaging must be used inside MessagingProvider");
    return ctx;
}
