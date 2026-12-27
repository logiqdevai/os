/**
 * 12 §11 — self-destructing messages blow up when their time is up. The whole message row:
 *   1. fuse (650 ms): a burning fuse runs along the row, the row heats up red and shakes harder and harder;
 *   2. boom: flash over the row, a shockwave, sparks and smoke, and the row shatters into pieces that fly apart
 *      (each piece is a clipped copy of the row, so the real text and files break up);
 *   3. the gap closes, then `onDone` replaces the message ("This message disappeared." or nothing).
 * Drawn on a fixed layer over the page so pieces can fly past the message list. Colours are read from the theme
 * tokens (light and dark). With prefers-reduced-motion it only fades out.
 */

const FUSE_MS = 650;
const FLY_MS = 950;
const COLLAPSE_MS = 280;

const rand = (min: number, max: number) => min + Math.random() * (max - min);

function token(name: string, fallback: string) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

/** The first non-transparent background behind the row, so the pieces are solid chunks. */
function backgroundBehind(el: HTMLElement) {
    for (let node: HTMLElement | null = el; node; node = node.parentElement) {
        const bg = getComputedStyle(node).backgroundColor;
        if (bg && bg !== "transparent" && !/rgba\(.*,\s*0\)$/.test(bg)) return bg;
    }
    return token("--background", "white");
}

function el(style: Partial<CSSStyleDeclaration>, parent: HTMLElement) {
    const d = document.createElement("div");
    Object.assign(d.style, { position: "absolute", pointerEvents: "none" }, style);
    parent.appendChild(d);
    return d;
}

/** Jittered grid corners shared by neighbouring pieces, so the pieces fit together before they fly. */
function shardPolygons(w: number, h: number) {
    const cols = Math.max(5, Math.min(14, Math.round(w / 100)));
    const rows = h > 70 ? 3 : 2;
    const pts: { x: number; y: number }[][] = [];
    for (let r = 0; r <= rows; r++) {
        pts.push([]);
        for (let c = 0; c <= cols; c++) {
            const edgeX = c === 0 || c === cols;
            const edgeY = r === 0 || r === rows;
            pts[r].push({
                x: (c / cols) * w + (edgeX ? 0 : rand(-0.3, 0.3) * (w / cols)),
                y: (r / rows) * h + (edgeY ? 0 : rand(-0.3, 0.3) * (h / rows)),
            });
        }
    }
    const shards: { poly: { x: number; y: number }[]; cx: number; cy: number }[] = [];
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const quad = [pts[r][c], pts[r][c + 1], pts[r + 1][c + 1], pts[r + 1][c]];
            // Split every cell into two triangles along a random diagonal: more, sharper pieces.
            const tris = Math.random() > 0.5 ? [[quad[0], quad[1], quad[2]], [quad[0], quad[2], quad[3]]] : [[quad[0], quad[1], quad[3]], [quad[1], quad[2], quad[3]]];
            for (const poly of tris) shards.push({ poly, cx: poly.reduce((s, p) => s + p.x, 0) / 3, cy: poly.reduce((s, p) => s + p.y, 0) / 3 });
        }
    }
    return shards;
}

export function explodeMessageRow(row: HTMLElement, onDone: () => void): () => void {
    let cancelled = false;
    const timers: number[] = [];
    const anims: Animation[] = [];
    const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(() => !cancelled && fn(), ms));
    const animate = (target: Element, frames: Keyframe[], opts: KeyframeAnimationOptions) => {
        const a = target.animate(frames, { fill: "forwards", ...opts });
        anims.push(a);
        return a;
    };
    const restoreRow = () => {
        anims.forEach((a) => a.cancel());
        row.style.removeProperty("visibility");
    };

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        animate(row, [{ opacity: 1 }, { opacity: 0 }], { duration: 250 });
        later(250, () => { onDone(); requestAnimationFrame(restoreRow); });
        return () => { cancelled = true; timers.forEach(clearTimeout); restoreRow(); };
    }

    const danger = token("--danger", "#dc2626");
    const warning = token("--warning", "#f59e0b");
    const smoke = token("--muted-foreground", "#888");
    const rect = row.getBoundingClientRect();
    const { width: w, height: h } = rect;
    // The blast starts where the text starts (after the avatar), not in the middle of a wide row.
    const ox = Math.min(w * 0.3, 240);
    const oy = h / 2;

    const layer = document.createElement("div");
    Object.assign(layer.style, { position: "fixed", left: `${rect.left}px`, top: `${rect.top}px`, width: `${w}px`, height: `${h}px`, pointerEvents: "none", zIndex: "60", overflow: "visible" });
    layer.setAttribute("aria-hidden", "true");
    document.body.appendChild(layer);
    const removeLayer = () => layer.remove();

    // ---- 1. Fuse ----------------------------------------------------------------------------------------------
    const heat = el({ inset: "0", borderRadius: "6px", background: `linear-gradient(90deg, color-mix(in oklab, ${danger} 22%, transparent), color-mix(in oklab, ${warning} 10%, transparent))`, opacity: "0" }, layer);
    animate(heat, [{ opacity: 0 }, { opacity: 0.6, offset: 0.4 }, { opacity: 0.3, offset: 0.55 }, { opacity: 1 }], { duration: FUSE_MS, easing: "ease-in" });
    const fuse = el({ left: "0", bottom: "1px", height: "2px", width: `${w}px`, background: `linear-gradient(90deg, ${danger}, ${warning})`, borderRadius: "2px", transformOrigin: "left center" }, layer);
    animate(fuse, [{ transform: "scaleX(1)" }, { transform: `scaleX(${ox / w})` }], { duration: FUSE_MS, easing: "linear" });
    const head = el({ left: "-5px", bottom: "-3px", width: "10px", height: "10px", borderRadius: "9999px", background: warning, boxShadow: `0 0 10px 4px ${warning}, 0 0 18px 6px ${danger}` }, layer);
    animate(head, [{ transform: `translateX(${w}px) scale(1)` }, { transform: `translateX(${(w + ox) / 2}px) scale(1.4)` }, { transform: `translateX(${ox}px) scale(1)` }], { duration: FUSE_MS, easing: "linear" });
    animate(head, [{ opacity: 1 }, { opacity: 0.6 }, { opacity: 1 }], { duration: 90, iterations: Math.ceil(FUSE_MS / 90), fill: "none" });
    // Shaking that grows until the blast.
    const shake: Keyframe[] = [];
    for (let i = 0; i <= 14; i++) {
        const amp = 0.5 + (i / 14) * 3.5;
        shake.push({ transform: i === 14 ? "none" : `translate(${(i % 2 ? 1 : -1) * amp}px, ${rand(-0.6, 0.6) * amp}px) rotate(${(i % 2 ? -1 : 1) * amp * 0.08}deg)` });
    }
    animate(row, shake, { duration: FUSE_MS, easing: "linear", fill: "none" });

    // ---- 2. Boom ----------------------------------------------------------------------------------------------
    later(FUSE_MS, () => {
        heat.remove();
        fuse.remove();
        head.remove();
        // The list may have moved during the fuse (new messages, images loading): follow the row.
        const now = row.getBoundingClientRect();
        Object.assign(layer.style, { left: `${now.left}px`, top: `${now.top}px` });
        const bg = backgroundBehind(row);

        // The pieces: clipped copies of the row, laid exactly over it, then thrown away from the blast.
        for (const s of shardPolygons(w, h)) {
            const piece = row.cloneNode(true) as HTMLElement;
            piece.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
            piece.removeAttribute("id");
            Object.assign(piece.style, {
                position: "absolute", left: "0", top: "0", width: `${w}px`, height: `${h}px`, margin: "0", boxSizing: "border-box",
                background: bg, clipPath: `polygon(${s.poly.map((p) => `${p.x.toFixed(1)}px ${p.y.toFixed(1)}px`).join(",")})`,
                pointerEvents: "none", willChange: "transform, opacity", transformOrigin: `${s.cx}px ${s.cy}px`,
                filter: `drop-shadow(0 0 1px color-mix(in oklab, ${danger} 60%, transparent))`,
            });
            layer.appendChild(piece);
            const dx = s.cx - ox;
            const dy = s.cy - oy;
            const len = Math.hypot(dx, dy) || 1;
            const near = 1 - Math.min(1, len / Math.max(w, 1));
            const dist = rand(90, 220) + near * 160;
            const tx = (dx / len) * dist;
            const ty = (dy / len) * dist * 0.9 - rand(10, 50);
            const rot = rand(-140, 140);
            animate(piece, [
                { transform: "translate(0,0) rotate(0)", opacity: 1 },
                { transform: `translate(${tx * 0.65}px, ${ty * 0.65}px) rotate(${rot * 0.6}deg) scale(0.95)`, opacity: 1, offset: 0.45 },
                { transform: `translate(${tx}px, ${ty + rand(60, 140)}px) rotate(${rot}deg) scale(0.75)`, opacity: 0 },
            ], { duration: FLY_MS + rand(-150, 150), easing: "cubic-bezier(.15,.75,.35,1)" });
        }
        row.style.visibility = "hidden";

        // Flash over the whole row, then the fireball at the blast point.
        const flash = el({ inset: "0", background: `color-mix(in oklab, ${warning} 55%, white)`, borderRadius: "6px", mixBlendMode: "screen" }, layer);
        animate(flash, [{ opacity: 0.9 }, { opacity: 0 }], { duration: 220, easing: "ease-out" });
        const r = Math.max(h, 80);
        const fire = el({ left: `${ox - r}px`, top: `${oy - r}px`, width: `${r * 2}px`, height: `${r * 2}px`, borderRadius: "9999px", background: `radial-gradient(circle, white 0%, ${warning} 25%, ${danger} 55%, transparent 72%)` }, layer);
        animate(fire, [{ transform: "scale(0.15)", opacity: 1 }, { transform: "scale(1.2)", opacity: 0.9, offset: 0.35 }, { transform: "scale(1.7)", opacity: 0 }], { duration: 650, easing: "ease-out" });
        // Shockwave: an ellipse as wide as the row.
        const ring = el({ left: `${ox - 30}px`, top: `${oy - 30}px`, width: "60px", height: "60px", borderRadius: "9999px", border: `3px solid ${danger}`, boxShadow: `0 0 12px ${warning}` }, layer);
        animate(ring, [{ transform: "scale(0.2, 0.2)", opacity: 1 }, { transform: `scale(${Math.min(w / 60, 14)}, ${Math.max(2.5, h / 24)})`, opacity: 0 }], { duration: 700, easing: "cubic-bezier(.1,.8,.3,1)" });
        // Sparks with a little gravity.
        for (let i = 0; i < 36; i++) {
            const a = rand(0, Math.PI * 2);
            const d = rand(60, 320);
            const size = rand(3, 7);
            const spark = el({ left: `${ox - size / 2}px`, top: `${oy - size / 2}px`, width: `${size}px`, height: `${size}px`, borderRadius: "9999px", background: i % 3 ? warning : danger, boxShadow: `0 0 6px ${warning}` }, layer);
            animate(spark, [
                { transform: "translate(0,0)", opacity: 1 },
                { transform: `translate(${Math.cos(a) * d * 0.7}px, ${Math.sin(a) * d * 0.45}px)`, opacity: 1, offset: 0.6 },
                { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d * 0.5 + rand(30, 90)}px) scale(0.3)`, opacity: 0 },
            ], { duration: rand(500, 900), easing: "cubic-bezier(.2,.7,.4,1)" });
        }
        // Smoke drifting up.
        for (let i = 0; i < 5; i++) {
            const size = rand(30, 60);
            const puff = el({ left: `${ox - size / 2 + rand(-40, 40)}px`, top: `${oy - size / 2 + rand(-10, 10)}px`, width: `${size}px`, height: `${size}px`, borderRadius: "9999px", background: `color-mix(in oklab, ${smoke} 22%, transparent)`, filter: "blur(10px)" }, layer);
            animate(puff, [{ transform: "scale(0.4)", opacity: 0 }, { transform: "scale(1)", opacity: 0.45, offset: 0.25 }, { transform: `translate(${rand(-30, 30)}px, ${rand(-60, -30)}px) scale(2.4)`, opacity: 0 }], { duration: rand(900, 1300), delay: 80, easing: "ease-out" });
        }
        // The conversation takes the hit too.
        const list = row.parentElement;
        if (list) animate(list, [{ transform: "translate(0,0)" }, { transform: "translate(-4px, 2px)" }, { transform: "translate(3px, -2px)" }, { transform: "translate(-2px, 1px)" }, { transform: "none" }], { duration: 260, easing: "ease-out", fill: "none" });
    });

    // ---- 3. Close the gap, then replace the message -------------------------------------------------------------
    later(FUSE_MS + FLY_MS - 200, () => {
        animate(row, [{ height: `${h}px`, minHeight: "0", paddingTop: getComputedStyle(row).paddingTop, paddingBottom: getComputedStyle(row).paddingBottom }, { height: "0px", minHeight: "0", paddingTop: "0px", paddingBottom: "0px" }], { duration: COLLAPSE_MS, easing: "ease-in-out" });
    });
    later(FUSE_MS + FLY_MS - 200 + COLLAPSE_MS, () => {
        onDone();
        // React may reuse this element for the placeholder: give it back its own styles once it re-renders.
        requestAnimationFrame(() => requestAnimationFrame(restoreRow));
        later(400, removeLayer);
    });

    return () => {
        cancelled = true;
        timers.forEach(clearTimeout);
        restoreRow();
        removeLayer();
    };
}
