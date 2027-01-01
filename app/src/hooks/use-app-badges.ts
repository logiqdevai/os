import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { usePermissions } from "@/hooks/use-permission";
import { useRealtimeEvent } from "@/hooks/use-realtime";
import { messagingKeys } from "@/features/messaging/hooks/use-messaging";
import { getMyChannels } from "@/features/messaging/services/messaging.services";
import type { MyChannel } from "@/features/messaging/interfaces/messaging.interfaces";
import { supportKeys } from "@/features/support/hooks/use-support";
import { getConversationCounts } from "@/features/support/services/support.services";
import { Routes } from "@/routes/routes";

/** Unread messages across my channels and DMs: muted channels only count their mentions (as their sidebar row does). */
export function unreadMessages(channels: MyChannel[], now = Date.now()) {
    return channels.reduce((sum, c) => {
        const muted = !!c.muted_until && new Date(c.muted_until).getTime() > now;
        return sum + (muted ? c.mention_count : c.unread_count);
    }, 0);
}

/**
 * Unread counts for the app icons of the rail and the mobile app grid, by app id: Messages (unread messages in my channels
 * and DMs) and Support (open / pending conversations with a customer message I have not read). Both reuse the caches of
 * their apps, so opening a channel or conversation clears the badge at once.
 * Messages stays live over the shared realtime stream (outside Messages; inside, the Messages page keeps its sidebar
 * counts live itself); Support polls, and is live while the Support app is open (its socket refreshes the counts).
 * @api GET /messaging/channels · GET /support/conversations/counts
 * @perm messaging.channels.read · support.conversations.read
 */
export function useAppBadges(): Record<string, number> {
    const qc = useQueryClient();
    const perms = usePermissions();
    const { pathname } = useLocation();
    const canMessages = perms.loaded && perms.can("messaging.channels.read");
    const canSupport = perms.loaded && perms.can("support.conversations.read");
    const inMessages = pathname === Routes.messages.root || pathname.startsWith("/messages/");

    const channels = useQuery({ queryKey: messagingKeys.mine, queryFn: getMyChannels, staleTime: 30_000, refetchInterval: 120_000, enabled: canMessages });
    const support = useQuery({ queryKey: supportKeys.conversationCounts, queryFn: getConversationCounts, refetchInterval: 30_000, enabled: canSupport });

    // A burst of messages (or reads in another tab) collapses into one refetch of my channel list.
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    useEffect(() => () => clearTimeout(timer.current), []);
    const refreshChannels = () => {
        clearTimeout(timer.current);
        timer.current = setTimeout(() => qc.invalidateQueries({ queryKey: messagingKeys.mine }), 500);
    };
    const listen = canMessages && !inMessages;
    useRealtimeEvent("messaging.message.created", refreshChannels, listen);
    useRealtimeEvent("messaging.message.deleted", refreshChannels, listen);
    useRealtimeEvent("messaging.read", refreshChannels, listen);
    useRealtimeEvent("messaging.mention.created", refreshChannels, listen);

    return {
        messages: canMessages ? unreadMessages(channels.data?.data ?? []) : 0,
        support: canSupport ? support.data?.unread ?? 0 : 0,
    };
}
