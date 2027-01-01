import { lazy } from "react";
import { Route, Routes } from "react-router-dom";
import ApiReferenceShell from "./components/api-reference-shell";
import { page } from "@/routes/page-boundary";

const Introduction = lazy(() => import("./pages/api-introduction"));
const Tag = lazy(() => import("./pages/api-tag"));
const Endpoint = lazy(() => import("./pages/api-endpoint"));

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
