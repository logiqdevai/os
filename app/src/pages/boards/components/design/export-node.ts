/**
 * Client-side export of one layer with the board's own engine (21 §7 "Export assets per layer"): raster at a scale,
 * SVG or PDF; also the code emitters used by Inspect mode. Loaded on demand (the IO formats are large).
 */
import type { BoardLive } from "@/pages/boards/engine/board-live";

type Registry = { exportContent(format: string, request: unknown, options: unknown, context?: unknown): Promise<{ data: Uint8Array | string; mimeType?: string } | Uint8Array | string | null> };

let registry: Promise<Registry> | null = null;
async function io(): Promise<Registry> {
    registry ??= import("@open-pencil/core/io").then((m) => {
        const mod = m as unknown as { IORegistry: new (formats: unknown) => Registry; BUILTIN_IO_FORMATS: unknown };
        return new mod.IORegistry(mod.BUILTIN_IO_FORMATS);
    });
    return registry;
}

const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", svg: "image/svg+xml", pdf: "application/pdf" };

export async function exportNode(live: BoardLive, nodeId: string, format: "PNG" | "JPG" | "WEBP" | "SVG" | "PDF", scale = 1): Promise<Blob> {
    const id = format.toLowerCase();
    const out = await (await io()).exportContent(id, { graph: live.editor.graph, target: { scope: "node", nodeId } }, { scale, format, quality: 0.92 });
    const data = out && typeof out === "object" && "data" in out ? out.data : out;
    if (!data) throw new Error("Nothing to export: the layer is empty or hidden.");
    return new Blob([typeof data === "string" ? data : (data as Uint8Array).slice().buffer as ArrayBuffer], { type: MIME[id] });
}

/** Code for a layer: html, jsx (React), tailwind-jsx; CSS is derived from the HTML emitter's inline styles. */
export async function exportCode(live: BoardLive, nodeId: string, format: "html" | "jsx" | "tailwind-jsx"): Promise<string> {
    const out = await (await io()).exportContent(format, { graph: live.editor.graph, target: { scope: "node", nodeId } }, {});
    const data = out && typeof out === "object" && "data" in out ? out.data : out;
    return typeof data === "string" ? data : data ? new TextDecoder().decode(data as Uint8Array) : "";
}
