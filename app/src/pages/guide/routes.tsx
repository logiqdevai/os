import { lazy, Suspense, type ReactElement } from "react";
import { Route, Routes } from "react-router-dom";
import { PageSkeleton } from "@/components/ui/states";
import ErrorBoundary from "@/components/ui/error-boundary";
import GuideShell from "./components/guide-shell";

const Home = lazy(() => import("./pages/guide-home"));
const Category = lazy(() => import("./pages/guide-category"));
const Article = lazy(() => import("./pages/guide-article"));

const page = (el: ReactElement) => (
    <ErrorBoundary>
        <Suspense fallback={<PageSkeleton />}>{el}</Suspense>
    </ErrorBoundary>
);

/** /guide/* — the public Guide (product documentation, 21). Content: api/src/assets/help. */
export default function GuideRoutes() {
    return (
        <Routes>
            <Route element={<GuideShell />}>
                <Route index element={page(<Home />)} />
                <Route path=":category" element={page(<Category />)} />
                <Route path=":category/:slug" element={page(<Article />)} />
            </Route>
        </Routes>
    );
}
