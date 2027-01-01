import { useEffect } from "react";

/** Keeps the page out of search engines: it is reachable only by its link. */
export function useNoIndex() {
    useEffect(() => {
        const meta = document.createElement("meta");
        meta.name = "robots";
        meta.content = "noindex, nofollow";
        document.head.appendChild(meta);
        return () => meta.remove();
    }, []);
}
