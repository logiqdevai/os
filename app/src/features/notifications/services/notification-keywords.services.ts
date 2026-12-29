import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type { NotificationKeyword, NotificationKeywordDto, NotificationKeywordList } from "../interfaces/notification-keywords.interfaces";
import type { NotificationAnalytics, NotificationAnalyticsQuery } from "../interfaces/notification-analytics.interfaces";

const R = ApiRoutes.notifications;

export const getNotificationKeywords = async (): Promise<NotificationKeywordList> => (await axiosInstance.get(R.preferences.keywords)).data;
export const createNotificationKeyword = async (dto: NotificationKeywordDto & { keyword: string }): Promise<NotificationKeyword> => (await axiosInstance.post(R.preferences.keywords, dto)).data;
export const updateNotificationKeyword = async ({ id, ...dto }: NotificationKeywordDto & { id: string }): Promise<NotificationKeyword> =>
    (await axiosInstance.patch(R.preferences.keyword(id), dto)).data;
export const deleteNotificationKeyword = async (id: string) => (await axiosInstance.delete(R.preferences.keyword(id))).data;

export const getNotificationAnalytics = async (params: NotificationAnalyticsQuery): Promise<NotificationAnalytics> => (await axiosInstance.get(R.admin.analytics, { params })).data;
