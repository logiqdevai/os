import { lazy } from "react";
import { Route, Routes } from "react-router-dom";

const SearchPage = lazy(() => import("./pages/results"));

/** /search — global search results (every signed-in member; each record type is permission- and scope-checked on the server). */
export default function SearchRoutes() {
    return (
        <Routes>
            <Route index element={<SearchPage />} />
        </Routes>
    );
}
