import { lazy } from "react";
import { Route, Routes } from "react-router-dom";
import GuideShell from "./components/guide-shell";
import { page } from "@/routes/page-boundary";

const Home = lazy(() => import("./pages/guide-home"));
const Category = lazy(() => import("./pages/guide-category"));
const Article = lazy(() => import("./pages/guide-article"));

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
