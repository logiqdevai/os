import { lazy, Suspense, type ReactElement } from "react";
import { Route, Routes } from "react-router-dom";
import { PageSkeleton } from "@/components/ui/states";
import ErrorBoundary from "@/components/ui/error-boundary";
import ApiReferenceShell from "./components/api-reference-shell";

const Introduction = lazy(() => import("./pages/api-introduction"));
const Tag = lazy(() => import("./pages/api-tag"));
const Endpoint = lazy(() => import("./pages/api-endpoint"));

const page = (el: ReactElement) => (
    <ErrorBoundary>
        <Suspense fallback={<PageSkeleton />}>{el}</Suspense>
    </ErrorBoundary>
);

/** /api-reference/* — the public REST API reference, built from the OpenAPI document (api/src/modules/api-reference). */
export default function ApiReferenceRoutes() {
    return (
        <Routes>
            <Route element={<ApiReferenceShell />}>
                <Route index element={page(<Introduction />)} />
                <Route path=":tag" element={page(<Tag />)} />
                <Route path=":tag/:slug" element={page(<Endpoint />)} />
            </Route>
        </Routes>
    );
}
