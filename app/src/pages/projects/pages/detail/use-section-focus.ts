import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";

/** Link into a project tab at one section or row: `?tab=governance&focus=project-gate-<id>`. */
export const projectFocusSearch = (tab: string, focus?: string) => `?tab=${tab}${focus ? `&focus=${encodeURIComponent(focus)}` : ""}`;

const HIGHLIGHT = ["ring-2", "ring-primary/60", "ring-offset-2", "ring-offset-background"];

/**
 * Scrolls to the element whose id is in `?focus=` once the tab has rendered it (lists load after the tab opens), highlights
 * it for a moment, then drops the parameter so a refresh or another tab does not jump again.
 */
export function useSectionFocus(tab: string) {
    const [sp, setSp] = useSearchParams();
    const focus = sp.get("focus");
    useEffect(() => {
        if (!focus) return;
        let frame = 0;
        const started = Date.now();
        const tryFocus = () => {
            const el = document.getElementById(focus);
            if (!el) {
                if (Date.now() - started < 5000) frame = requestAnimationFrame(tryFocus);
                return;
            }
            el.scrollIntoView({ behavior: "smooth", block: "start" });
            el.classList.add(...HIGHLIGHT);
            // Not cleared on cleanup: dropping the parameter below re-runs this effect.
            setTimeout(() => el.classList.remove(...HIGHLIGHT), 2000);
            setSp((prev) => { const n = new URLSearchParams(prev); n.delete("focus"); return n; }, { replace: true });
        };
        frame = requestAnimationFrame(tryFocus);
        return () => cancelAnimationFrame(frame);
    }, [focus, tab, setSp]);
}
