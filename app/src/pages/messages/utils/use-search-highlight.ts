import { useEffect, type RefObject } from "react";

/**
 * 12 §30 — highlights search terms inside an element with the CSS Custom Highlight API (`::highlight(msg-search)` in
 * index.css). Nothing is inserted into the DOM, so React-rendered (and later decrypted) message bodies stay intact.
 * Ranges are recomputed when the content changes. Browsers without the API simply show no highlight.
 */
const NAME = "msg-search";

function shared(): Highlight | null {
    if (typeof CSS === "undefined" || !("highlights" in CSS) || typeof Highlight === "undefined") return null;
    let h = CSS.highlights.get(NAME);
    if (!h) {
        h = new Highlight();
        CSS.highlights.set(NAME, h);
    }
    return h;
}

function rangesFor(root: HTMLElement, terms: string[]): Range[] {
    const needles = terms.map((t) => t.toLowerCase()).filter(Boolean);
    if (!needles.length) return [];
    const out: Range[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent?.toLowerCase() ?? "";
        if (!text.trim()) continue;
        for (const n of needles) {
            for (let i = text.indexOf(n); i !== -1; i = text.indexOf(n, i + n.length)) {
                const r = new Range();
                r.setStart(node, i);
                r.setEnd(node, i + n.length);
                out.push(r);
            }
        }
    }
    return out;
}

export function useSearchHighlight(ref: RefObject<HTMLElement | null>, terms: string[]) {
    const key = terms.join("\u0000");
    useEffect(() => {
        const root = ref.current;
        const h = shared();
        if (!root || !h || !key) return;
        const words = key.split("\u0000");
        let mine: Range[] = [];
        const apply = () => {
            mine.forEach((r) => h.delete(r));
            mine = rangesFor(root, words);
            mine.forEach((r) => h.add(r));
        };
        apply();
        const observer = new MutationObserver(apply);
        observer.observe(root, { childList: true, subtree: true, characterData: true });
        return () => {
            observer.disconnect();
            mine.forEach((r) => h.delete(r));
        };
    }, [ref, key]);
}
