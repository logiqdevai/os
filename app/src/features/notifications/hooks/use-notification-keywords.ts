import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEntityRemove, useEntityUpdate } from "@/lib/query/optimistic";
import * as service from "../services/notification-keywords.services";
import type { NotificationKeywordDto } from "../interfaces/notification-keywords.interfaces";
import type { NotificationAnalyticsQuery } from "../interfaces/notification-analytics.interfaces";
import { NOTIFICATIONS_KEY } from "./use-notifications";
import { NOTIFICATION_ADMIN_KEY } from "./use-notification-admin";

const KEYWORDS_KEY = [...NOTIFICATIONS_KEY, "keywords"] as const;

/** 14 §6, 12 §32 — the signed-in member's keyword subscriptions. */
export const useNotificationKeywords = (enabled = true) => useQuery({ queryKey: KEYWORDS_KEY, queryFn: service.getNotificationKeywords, enabled });

export const useCreateNotificationKeyword = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: service.createNotificationKeyword,
        meta: { errorTitle: "Could not add the keyword" },
        onSettled: () => qc.invalidateQueries({ queryKey: KEYWORDS_KEY }),
    });
};

/** Toggle / pause / rename: the row changes at once; a refusal rolls back. */
export const useUpdateNotificationKeyword = () =>
    useEntityUpdate<NotificationKeywordDto>({ root: KEYWORDS_KEY, mutationFn: service.updateNotificationKeyword, meta: { errorTitle: "Could not update the keyword" } });

export const useDeleteNotificationKeyword = () =>
    useEntityRemove({ root: KEYWORDS_KEY, mutationFn: service.deleteNotificationKeyword, meta: { errorTitle: "Could not delete the keyword" } });

/** 14 §16 — organization notification analytics (notifications.analytics.read). */
export const useNotificationAnalytics = (params: NotificationAnalyticsQuery, enabled = true) =>
    useQuery({ queryKey: [...NOTIFICATION_ADMIN_KEY, "analytics", params], queryFn: () => service.getNotificationAnalytics(params), placeholderData: keepPreviousData, enabled });
