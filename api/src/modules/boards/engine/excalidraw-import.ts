import type { BoardSession } from './headless-board-engine';

/**
 * 21 §15 — Excalidraw import. OpenPencil has no Excalidraw reader, so a `.excalidraw` file (or Excalidraw clipboard
 * JSON) is drawn element by element with the engine's own tools: shapes, text, connectors bound to their shapes,
 * freehand strokes and frames, keeping colours, stroke widths, dashes, opacity, rotation, text and positions.
 * Images and embeds are skipped and listed in the fidelity report.
 */

interface ExElement {
    id: string;
    type: string;
    x: number;
    y: number;
    width: number;
    height: number;
    angle?: number;
    strokeColor?: string;
    backgroundColor?: string;
    fillStyle?: string;
    strokeWidth?: number;
    strokeStyle?: 'solid' | 'dashed' | 'dotted';
    roughness?: number;
    opacity?: number;
    roundness?: { type: number; value?: number } | null;
    isDeleted?: boolean;
    groupIds?: string[];
    frameId?: string | null;
    boundElements?: { id: string; type: string }[] | null;
    // text
    text?: string;
    originalText?: string;
    fontSize?: number;
    fontFamily?: number;
    textAlign?: 'left' | 'center' | 'right';
    verticalAlign?: 'top' | 'middle' | 'bottom';
    containerId?: string | null;
    // linear
    points?: [number, number][];
    startBinding?: { elementId: string } | null;
    endBinding?: { elementId: string } | null;
    startArrowhead?: string | null;
    endArrowhead?: string | null;
    elbowed?: boolean;
    // frame
    name?: string | null;
}

export interface ExcalidrawImportReport {
    source_format: 'excalidraw';
    elements: number;
    imported: Record<string, number>;
    skipped: { id: string; type: string; reason: string }[];
    approximated: { id: string; type: string; note: string }[];
    groups_flattened: number;
}

const SKIPPED_TYPES: Record<string, string> = {
    image: 'Images are not imported from Excalidraw files yet; add the image to the board again',
    embeddable: 'Embedded web content is not supported',
    iframe: 'Embedded web content is not supported',
    magicframe: 'AI frames are not supported',
};

/** Excalidraw arrowhead → OpenPencil connector cap. */
function cap(head: string | null | undefined): string {
    switch (head) {
        case 'arrow': return 'ARROW_LINES';
        case 'triangle': case 'triangle_outline': return 'ARROW_EQUILATERAL'; // TRIANGLE_FILLED is Figma's reversed triangle
        case 'dot': case 'circle': case 'circle_outline': return 'CIRCLE_FILLED';
        case 'diamond': case 'diamond_outline': return 'DIAMOND_FILLED';
        default: return 'NONE';
    }
}

/** A colour the engine accepts (#rgb / #rrggbb / #rrggbbaa), or null for transparent / unknown. */
function color(value: string | undefined): string | null {
    if (!value || value === 'transparent') return null;
    const v = value.trim();
    if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v)) return v;
    return null;
}

/** Parse and validate Excalidraw JSON (a `.excalidraw` file or `excalidraw/clipboard` data). */
export function parseExcalidraw(input: string | Buffer): ExElement[] {
    let data: any;
    try {
        data = JSON.parse(typeof input === 'string' ? input : input.toString('utf8'));
    } catch {
        throw new Error('This is not an Excalidraw file (invalid JSON)');
    }
    const elements = Array.isArray(data) ? data : data?.elements;
    if (!Array.isArray(elements) || (data?.type && !String(data.type).startsWith('excalidraw'))) {
        throw new Error('This is not an Excalidraw file (no "elements" list)');
    }
    return (elements as ExElement[]).filter((e) => e && typeof e === 'object' && typeof e.id === 'string' && typeof e.type === 'string' && !e.isDeleted).slice(0, 20_000);
}

/**
 * Draw Excalidraw `elements` on the session's current page. Coordinates are kept, shifted by `offset` (used when adding
 * to a board that already has content).
 */
export async function drawExcalidraw(s: BoardSession, elements: ExElement[], opts: { offset?: { x: number; y: number } } = {}): Promise<ExcalidrawImportReport> {
    const report: ExcalidrawImportReport = { source_format: 'excalidraw', elements: elements.length, imported: {}, skipped: [], approximated: [], groups_flattened: 0 };
    const count = (type: string) => { report.imported[type] = (report.imported[type] ?? 0) + 1; };
    const skip = (e: ExElement, reason: string) => { if (report.skipped.length < 200) report.skipped.push({ id: e.id, type: e.type, reason }); };
    const approx = (e: ExElement, note: string) => { if (report.approximated.length < 200) report.approximated.push({ id: e.id, type: e.type, note }); };
    const dx = opts.offset?.x ?? 0;
    const dy = opts.offset?.y ?? 0;

    const byId = new Map(elements.map((e) => [e.id, e]));
    const nodeOf = new Map<string, string>(); // excalidraw id → node id
    const frames = new Map<string, ExElement>();
    const boundText = new Map<string, ExElement>(); // container id → its text
    for (const e of elements) {
        if (e.type === 'text' && e.containerId && byId.has(e.containerId)) boundText.set(e.containerId, e);
    }
    report.groups_flattened = new Set(elements.flatMap((e) => e.groupIds ?? [])).size;

    /** Position of `e` in its parent: inside its frame when it has one, else on the page. */
    const place = (e: ExElement) => {
        const f = e.frameId ? frames.get(e.frameId) : undefined;
        const parent = f ? nodeOf.get(f.id) : undefined;
        return parent && f ? { parent, x: e.x - f.x, y: e.y - f.y } : { parent: undefined, x: e.x + dx, y: e.y + dy };
    };

    const style = async (id: string, e: ExElement, opts2: { fill?: boolean } = {}) => {
        const fill = opts2.fill === false ? null : color(e.backgroundColor);
        if (fill) await s.run('set_fill', { id, color: fill });
        else s.graph.updateNode(id, { fills: [] });
        if (fill && e.fillStyle && e.fillStyle !== 'solid') approx(e, `fill style "${e.fillStyle}" drawn as a solid fill`);
        const stroke = color(e.strokeColor);
        if (stroke && (e.strokeWidth ?? 1) > 0) {
            await s.run('set_stroke', { id, color: stroke, weight: Math.max(0.1, e.strokeWidth ?? 1), align: 'CENTER' });
            if (e.strokeStyle === 'dashed' || e.strokeStyle === 'dotted') {
                const w = Math.max(1, e.strokeWidth ?? 1);
                const dash = e.strokeStyle === 'dashed' ? [w * 4, w * 3] : [w, w * 2];
                const node = s.graph.getNode(id);
                if (node?.strokes?.length) s.graph.updateNode(id, { strokes: node.strokes.map((st: any) => ({ ...st, dashPattern: dash })) });
            }
        } else {
            s.graph.updateNode(id, { strokes: [] });
        }
        if (typeof e.opacity === 'number' && e.opacity < 100) s.graph.updateNode(id, { opacity: Math.max(0, e.opacity) / 100 });
        // Excalidraw and the scene graph both rotate clockwise about the box centre, with x/y the unrotated corner.
        if (e.angle) s.graph.updateNode(id, { rotation: (e.angle * 180) / Math.PI });
    };

    const textNode = async (e: ExElement, parent: string | undefined, x: number, y: number, center?: { w: number; h: number }) => {
        const node = await s.run('create_shape', { type: 'TEXT', x, y, name: (e.text ?? '').slice(0, 40) || 'Text', ...(parent ? { parent_id: parent } : {}) });
        const text = e.originalText ?? e.text ?? '';
        if (text) await s.run('set_text', { id: node.id, text });
        if (e.fontSize) await s.run('update_node', { id: node.id, font_size: Math.min(Math.max(e.fontSize, 1), 1000) }).catch(() => undefined);
        const fill = color(e.strokeColor);
        if (fill) await s.run('set_fill', { id: node.id, color: fill }).catch(() => undefined);
        const align = e.textAlign === 'center' ? 'CENTER' : e.textAlign === 'right' ? 'RIGHT' : 'LEFT';
        await s.run('set_text_properties', { id: node.id, align_horizontal: center ? 'CENTER' : align }).catch(() => undefined);
        if (center) {
            // Centre the label in its shape, as Excalidraw draws bound text.
            const n = s.graph.getNode(node.id);
            if (n) s.graph.updateNode(node.id, { x: x + (center.w - n.width) / 2, y: y + (center.h - n.height) / 2 });
        }
        if (typeof e.opacity === 'number' && e.opacity < 100) s.graph.updateNode(node.id, { opacity: Math.max(0, e.opacity) / 100 });
        if (e.angle) s.graph.updateNode(node.id, { rotation: (e.angle * 180) / Math.PI });
        return node.id as string;
    };

    // 1. Frames first: other elements are placed inside them.
    for (const e of elements) {
        if (e.type !== 'frame') continue;
        const node = await s.run('create_shape', { type: 'FRAME', x: e.x + dx, y: e.y + dy, width: Math.max(1, e.width), height: Math.max(1, e.height), name: e.name || 'Frame' });
        s.graph.updateNode(node.id, { fills: [] });
        await s.run('set_stroke', { id: node.id, color: '#BBBBBB', weight: 1 }).catch(() => undefined);
        frames.set(e.id, e);
        nodeOf.set(e.id, node.id);
        count('frame');
    }

    // 2. Shapes, free text and freehand strokes, in Excalidraw's stacking order.
    for (const e of elements) {
        if (e.type === 'frame' || e.type === 'arrow' || e.type === 'line') continue;
        if (SKIPPED_TYPES[e.type]) { skip(e, SKIPPED_TYPES[e.type]); continue; }
        try {
            const { parent, x, y } = place(e);
            const w = Math.max(1, e.width || 1);
            const h = Math.max(1, e.height || 1);
            if (e.type === 'rectangle' || e.type === 'ellipse') {
                const node = await s.run('create_shape', { type: e.type === 'rectangle' ? 'RECTANGLE' : 'ELLIPSE', x, y, width: w, height: h, name: e.type === 'rectangle' ? 'Rectangle' : 'Ellipse', ...(parent ? { parent_id: parent } : {}) });
                if (e.type === 'rectangle' && e.roundness) await s.run('set_radius', { id: node.id, radius: Math.min(32, Math.min(w, h) * 0.25) }).catch(() => undefined);
                await style(node.id, e);
                nodeOf.set(e.id, node.id);
                count(e.type);
            } else if (e.type === 'diamond') {
                const node = await s.run('create_vector', { x, y, name: 'Diamond', path: `M ${w / 2} 0 L ${w} ${h / 2} L ${w / 2} ${h} L 0 ${h / 2} Z`, ...(parent ? { parent_id: parent } : {}) });
                await style(node.id, e);
                nodeOf.set(e.id, node.id);
                count('diamond');
            } else if (e.type === 'text') {
                if (e.containerId && byId.has(e.containerId)) continue; // drawn with its container
                nodeOf.set(e.id, await textNode(e, parent, x, y));
                count('text');
            } else if (e.type === 'freedraw') {
                const pts = e.points ?? [];
                if (pts.length < 2) { skip(e, 'Stroke has fewer than two points'); continue; }
                const minX = Math.min(...pts.map((p) => p[0]));
                const minY = Math.min(...pts.map((p) => p[1]));
                const path = pts.map((p, i) => `${i ? 'L' : 'M'} ${+(p[0] - minX).toFixed(2)} ${+(p[1] - minY).toFixed(2)}`).join(' ');
                const node = await s.run('create_vector', {
                    x: x + minX, y: y + minY, name: 'Drawing', path, stroke: color(e.strokeColor) ?? '#1E1E1E', stroke_weight: Math.max(0.5, e.strokeWidth ?? 1),
                    ...(parent ? { parent_id: parent } : {}),
                });
                s.graph.updateNode(node.id, { fills: [] });
                if (typeof e.opacity === 'number' && e.opacity < 100) s.graph.updateNode(node.id, { opacity: Math.max(0, e.opacity) / 100 });
                nodeOf.set(e.id, node.id);
                count('freedraw');
            } else {
                skip(e, `Element type "${e.type}" is not supported`);
                continue;
            }
            const label = boundText.get(e.id);
            if (label && e.type !== 'text') {
                await textNode({ ...label, angle: 0 }, parent, x, y, { w, h });
                count('text');
            }
        } catch (error) {
            skip(e, `Could not draw: ${(error as Error).message}`);
        }
    }

    // 3. Arrows and lines last, so the shapes they are bound to exist.
    for (const e of elements) {
        if (e.type !== 'arrow' && e.type !== 'line') continue;
        try {
            const pts = e.points?.length ? e.points : [[0, 0], [e.width, e.height]] as [number, number][];
            const first = pts[0];
            const last = pts[pts.length - 1];
            const startId = e.startBinding?.elementId ? nodeOf.get(e.startBinding.elementId) : undefined;
            const endId = e.endBinding?.elementId ? nodeOf.get(e.endBinding.elementId) : undefined;
            const label = boundText.get(e.id);
            const stroke = color(e.strokeColor) ?? '#1E1E1E';
            if (e.type === 'line' && !startId && !endId) {
                // A free line or polygon: a vector path keeps every point.
                const { parent, x, y } = place(e);
                const minX = Math.min(...pts.map((p) => p[0]));
                const minY = Math.min(...pts.map((p) => p[1]));
                const closed = pts.length > 2 && Math.hypot(first[0] - last[0], first[1] - last[1]) < 1;
                const path = pts.map((p, i) => `${i ? 'L' : 'M'} ${+(p[0] - minX).toFixed(2)} ${+(p[1] - minY).toFixed(2)}`).join(' ') + (closed ? ' Z' : '');
                const node = await s.run('create_vector', { x: x + minX, y: y + minY, name: 'Line', path, ...(parent ? { parent_id: parent } : {}) });
                await style(node.id, { ...e, angle: 0 }, { fill: closed });
                if (e.angle) approx(e, 'rotation of a line is not kept');
                nodeOf.set(e.id, node.id);
                count('line');
                if (label) approx(e, 'label on a free line dropped');
                continue;
            }
            const ax = e.x + dx;
            const ay = e.y + dy;
            const lineType = e.elbowed ? 'ELBOWED' : pts.length > 2 && e.roundness ? 'CURVED' : 'STRAIGHT';
            // Straight connectors attach to a shape's centre; the others pick the nearest side.
            const magnet = lineType === 'STRAIGHT' ? 'CENTER' : 'AUTO';
            const node = await s.run('create_connector', {
                start: startId ? { id: startId, magnet } : { x: ax + first[0], y: ay + first[1] },
                end: endId ? { id: endId, magnet } : { x: ax + last[0], y: ay + last[1] },
                line_type: lineType,
                start_cap: cap(e.startArrowhead),
                end_cap: e.type === 'line' ? 'NONE' : cap(e.endArrowhead === undefined ? 'arrow' : e.endArrowhead),
                ...(label?.text ? { label: label.originalText ?? label.text } : {}),
                name: e.type === 'arrow' ? 'Arrow' : 'Line',
            });
            const id = node?.id ?? node?.connector?.id;
            if (id) {
                await s.run('set_stroke', { id, color: stroke, weight: Math.max(0.5, e.strokeWidth ?? 2), align: 'CENTER' }).catch(() => undefined);
                if (e.strokeStyle === 'dashed' || e.strokeStyle === 'dotted') {
                    const w = Math.max(1, e.strokeWidth ?? 1);
                    const n = s.graph.getNode(id);
                    if (n?.strokes?.length) s.graph.updateNode(id, { strokes: n.strokes.map((st: any) => ({ ...st, dashPattern: e.strokeStyle === 'dashed' ? [w * 4, w * 3] : [w, w * 2] })) });
                }
                if (typeof e.opacity === 'number' && e.opacity < 100) s.graph.updateNode(id, { opacity: Math.max(0, e.opacity) / 100 });
                nodeOf.set(e.id, id);
            }
            if (pts.length > 2) approx(e, `${pts.length}-point ${e.type} drawn as a ${lineType.toLowerCase()} connector between its ends`);
            if ((e.startBinding && !startId) || (e.endBinding && !endId)) approx(e, 'bound to an element that was not imported; the end is left free');
            count(e.type);
        } catch (error) {
            skip(e, `Could not draw: ${(error as Error).message}`);
        }
    }
    return report;
}
