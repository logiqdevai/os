/**
 * 12 §11 — a self-destructing message breaks apart when its time is up: the row splits into fragments (clipped copies
 * of the row, so the real text and files break up) that pop out and fall away like confetti, with a few confetti bits
 * in the theme colours. Then the gap closes and `onDone` replaces the message. Drawn on a fixed layer over the page.
 * With prefers-reduced-motion it only fades out.
 */

const FALL_MS = 1100;
const COLLAPSE_MS = 250;
const CONFETTI_TOKENS = ["--primary", "--success", "--warning", "--danger", "--info", "--violet"];

const rand = (min: number, max: number) => min + Math.random() * (max - min);

const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** The first non-transparent background behind the row, so the fragments are solid pieces. */
function backgroundBehind(el: HTMLElement) {
    for (let node: HTMLElement | null = el; node; node = node.parentElement) {
        const bg = getComputedStyle(node).backgroundColor;
        if (bg && bg !== "transparent" && !/rgba\(.*,\s*0\)$/.test(bg)) return bg;
    }
    return token("--background") || "white";
}

/** Jittered grid split into triangles; neighbours share corners so the pieces fit together at the start. */
function fragments(w: number, h: number) {
    const cols = Math.max(5, Math.min(14, Math.round(w / 100)));
    const rows = h > 70 ? 3 : 2;
    const pts: { x: number; y: number }[][] = [];
    for (let r = 0; r <= rows; r++) {
        pts.push([]);
        for (let c = 0; c <= cols; c++) {
            const inX = c > 0 && c < cols;
            const inY = r > 0 && r < rows;
            pts[r].push({ x: (c / cols) * w + (inX ? rand(-0.3, 0.3) * (w / cols) : 0), y: (r / rows) * h + (inY ? rand(-0.3, 0.3) * (h / rows) : 0) });
        }
    }
    const out: { poly: { x: number; y: number }[]; cx: number; cy: number }[] = [];
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const q = [pts[r][c], pts[r][c + 1], pts[r + 1][c + 1], pts[r + 1][c]];
            const tris = Math.random() > 0.5 ? [[q[0], q[1], q[2]], [q[0], q[2], q[3]]] : [[q[0], q[1], q[3]], [q[1], q[2], q[3]]];
            for (const poly of tris) out.push({ poly, cx: (poly[0].x + poly[1].x + poly[2].x) / 3, cy: (poly[0].y + poly[1].y + poly[2].y) / 3 });
        }
    }
    return out;
}

/**
 * The server says a message expired (realtime `message.deleted`, expired) — usually just after this browser's own
 * countdown, but first when the clocks differ. Break the row apart if it is on screen; false when it is not.
 */
export function breakApartMessage(messageId: string, onDone: () => void) {
    const row = document.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(messageId)}"]`);
    if (!row) return false;
    explodeMessageRow(row, onDone);
    return true;
}

export function explodeMessageRow(row: HTMLElement, onDone: () => void): () => void {
    // Already breaking apart (countdown and server event both fire): that run replaces the message.
    if (row.dataset.exploding) return () => undefined;
    row.dataset.exploding = "1";
    let cancelled = false;
    const timers: number[] = [];
    /** Animations on the real row only: undone when the row is handed back to React. */
    const rowAnims: Animation[] = [];
    const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(() => !cancelled && fn(), ms));
    const animate = (target: Element, frames: Keyframe[], opts: KeyframeAnimationOptions) => {
        const a = target.animate(frames, { fill: "forwards", ...opts });
        if (target === row) rowAnims.push(a);
        return a;
    };
    const restoreRow = () => {
        rowAnims.forEach((a) => a.cancel());
        row.style.removeProperty("visibility");
        delete row.dataset.exploding;
    };

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        animate(row, [{ opacity: 1 }, { opacity: 0 }], { duration: 250 });
        later(250, () => { onDone(); requestAnimationFrame(restoreRow); });
        return () => { cancelled = true; timers.forEach(clearTimeout); restoreRow(); };
    }

    const rect = row.getBoundingClientRect();
    const { width: w, height: h } = rect;
    const layer = document.createElement("div");
    Object.assign(layer.style, { position: "fixed", left: `${rect.left}px`, top: `${rect.top}px`, width: `${w}px`, height: `${h}px`, pointerEvents: "none", zIndex: "60", overflow: "visible" });
    layer.setAttribute("aria-hidden", "true");
    document.body.appendChild(layer);
    const bg = backgroundBehind(row);

    // Fragments: pop up a little, then fall and tumble like confetti.
    for (const f of fragments(w, h)) {
        const piece = row.cloneNode(true) as HTMLElement;
        piece.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
        piece.removeAttribute("id");
        Object.assign(piece.style, {
            position: "absolute", left: "0", top: "0", width: `${w}px`, height: `${h}px`, margin: "0", boxSizing: "border-box", background: bg,
            clipPath: `polygon(${f.poly.map((p) => `${p.x.toFixed(1)}px ${p.y.toFixed(1)}px`).join(",")})`,
            pointerEvents: "none", willChange: "transform, opacity", transformOrigin: `${f.cx}px ${f.cy}px`,
        });
        layer.appendChild(piece);
        const drift = (f.cx / w - 0.5) * rand(60, 160) + rand(-40, 40);
        const up = rand(20, 60);
        const fall = rand(140, 260);
        const spin = rand(-220, 220);
        animate(piece, [
            { transform: "translate(0, 0) rotate(0)", opacity: 1 },
            { transform: `translate(${drift * 0.35}px, ${-up}px) rotate(${spin * 0.25}deg)`, opacity: 1, offset: 0.25 },
            { transform: `translate(${drift}px, ${fall}px) rotate(${spin}deg) scale(0.85)`, opacity: 0 },
        ], { duration: FALL_MS + rand(-200, 150), delay: rand(0, 80), easing: "cubic-bezier(.3,.1,.6,1)" });
    }
    row.style.visibility = "hidden";

    // Confetti in the theme colours, thrown up from along the row.
    const colors = CONFETTI_TOKENS.map(token).filter(Boolean);
    for (let i = 0; i < 40; i++) {
        const bit = document.createElement("div");
        const wide = Math.random() > 0.5;
        Object.assign(bit.style, {
            position: "absolute", left: `${rand(0.05, 0.6) * w}px`, top: `${rand(0.2, 0.8) * h}px`, width: `${wide ? 8 : 5}px`, height: `${wide ? 4 : 5}px`,
            borderRadius: wide ? "1px" : "9999px", background: colors[i % colors.length] || "currentColor", pointerEvents: "none",
        });
        layer.appendChild(bit);
        const dx = rand(-120, 120);
        animate(bit, [
            { transform: "translate(0,0) rotate(0)", opacity: 1 },
            { transform: `translate(${dx * 0.5}px, ${-rand(40, 110)}px) rotate(${rand(-180, 180)}deg)`, opacity: 1, offset: 0.3 },
            { transform: `translate(${dx}px, ${rand(120, 240)}px) rotate(${rand(-540, 540)}deg)`, opacity: 0 },
        ], { duration: rand(900, 1300), easing: "cubic-bezier(.25,.1,.5,1)" });
    }

    // Close the gap, then replace the message.
    later(FALL_MS - 350, () => {
        const cs = getComputedStyle(row);
        animate(row, [{ height: `${h}px`, minHeight: "0", paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom }, { height: "0px", minHeight: "0", paddingTop: "0px", paddingBottom: "0px" }], { duration: COLLAPSE_MS, easing: "ease-in-out" });
    });
    later(FALL_MS - 350 + COLLAPSE_MS, () => {
        onDone();
        // React may reuse this element for the placeholder: give it back its own styles once it re-renders.
        requestAnimationFrame(() => requestAnimationFrame(restoreRow));
        later(800, () => layer.remove());
    });

    return () => {
        cancelled = true;
        timers.forEach(clearTimeout);
        restoreRow();
        layer.remove();
    };
}
