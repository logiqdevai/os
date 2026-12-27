import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type { GuideArticle, GuideCategory, GuideSearchResponse } from "../interfaces/guide.interfaces";

const R = ApiRoutes.guide;

export const getGuideCategories = async (): Promise<GuideCategory[]> => (await axiosInstance.get(R.categories)).data;
export const getGuideCategory = async (slug: string): Promise<GuideCategory> => (await axiosInstance.get(R.category(slug))).data;
export const searchGuide = async (params: { q?: string; category?: string; limit?: number }): Promise<GuideSearchResponse> => (await axiosInstance.get(R.articles, { params })).data;
export const getGuideArticle = async (slug: string): Promise<GuideArticle> => (await axiosInstance.get(R.article(slug))).data;
