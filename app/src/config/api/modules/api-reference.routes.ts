/** API reference (public developer docs) API routes: api/src/modules/api-reference. No login needed. */
export const ApiReferenceApiRoutes = {
    nav: "/api-reference/nav",
    operation: (tag: string, slug: string) => `/api-reference/operations/${encodeURIComponent(tag)}/${encodeURIComponent(slug)}`,
    openapi: "/api-reference/openapi.json",
};
