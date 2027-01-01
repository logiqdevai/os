import { keepPreviousData, useQuery } from "@tanstack/react-query";
import * as s from "../services/guide.services";
import { STATIC } from "@/lib/query/stale";

const KEY = ["guide"] as const;
export const useGuideCategories = () => useQuery({ queryKey: [...KEY, "categories"], queryFn: s.getGuideCategories, ...STATIC });
export const useGuideCategory = (slug: string | undefined) =>
    useQuery({ queryKey: [...KEY, "category", slug], queryFn: () => s.getGuideCategory(slug as string), enabled: !!slug, retry: false, ...STATIC });
export const useGuideSearch = (q: string, category?: string) =>
    useQuery({ queryKey: [...KEY, "search", q, category], queryFn: () => s.searchGuide({ q, category, limit: 20 }), enabled: q.trim().length > 1, placeholderData: keepPreviousData, ...STATIC });
export const useGuideArticle = (slug: string | undefined) =>
    useQuery({ queryKey: [...KEY, "article", slug], queryFn: () => s.getGuideArticle(slug as string), enabled: !!slug, retry: false, ...STATIC });
