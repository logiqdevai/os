import { createHash } from 'node:crypto';
import type { BoardSession } from './headless-board-engine';

/**
 * 21 §8 — Figma REST import: the JSON of `GET /v1/files/:key` (or `/nodes`) becomes real, editable board nodes through
 * the engine's Figma Plugin API (`FigmaAPI` over the session graph). Pages → pages; FRAME / GROUP / COMPONENT /
 * COMPONENT_SET / INSTANCE → frames (with auto layout), SECTION → sections, RECTANGLE / ELLIPSE → shapes, TEXT → text
 * (font, size, weight, line height, letter spacing, alignment, fills, style runs), VECTOR / BOOLEAN_OPERATION / STAR /
 * LINE / REGULAR_POLYGON → the SVG Figma renders for them. Fills, strokes, effects, corner radii, opacity and
 * visibility are kept; image fills store the image bytes in the document's image map (the engine syncs them through
 * the Yjs document like a `.fig` import does). Everything else is counted in the fidelity report.
 *
 * No network here: the service fetches the file, image fills and SVGs and passes the bytes in.
 */

export interface FigmaUrlRef {
    fileKey: string;
    /** `1:2` form (the URL's `node-id=1-2`), or null for the whole file. */
    nodeId: string | null;
}

export class FigmaUrlError extends Error {
    readonly code = 'figma_url_invalid';
}

/** Parse a figma.com link: /file|design|board|proto|slides|deck/:key[/branch/:branchKey]/…?node-id=… */
export function parseFigmaUrl(raw: string): FigmaUrlRef {
    let url: URL;
    try {
        url = new URL(raw.trim());
    } catch {
        throw new FigmaUrlError('Paste a link to a Figma file (https://www.figma.com/design/…)');
    }
    if (url.protocol !== 'https:' || !/^(www\.)?figma\.com$/i.test(url.hostname)) throw new FigmaUrlError('The link must be a figma.com file link');
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length < 2 || !['file', 'design', 'board', 'proto', 'slides', 'deck'].includes(parts[0])) throw new FigmaUrlError('The link must point to a Figma file (…/design/<key>/…)');
    let key = parts[1];
    if (parts[2] === 'branch' && parts[3]) key = parts[3];
    if (!/^[A-Za-z0-9]{10,64}$/.test(key)) throw new FigmaUrlError('The link has no valid Figma file key');
    const node = url.searchParams.get('node-id');
    let nodeId: string | null = null;
    if (node) {
        const normalized = node.replace(/-/g, ':');
        if (!/^[A-Za-z0-9:;]{3,120}$/.test(normalized)) throw new FigmaUrlError('The link has an invalid node-id');
        // The document root (0:0) and a page id mean "everything" / that page; both work with /nodes.
        nodeId = normalized === '0:0' ? null : normalized;
    }
    return { fileKey: key, nodeId };
}

/** Node types rendered through Figma's SVG export. */
export const VECTOR_TYPES = new Set(['VECTOR', 'BOOLEAN_OPERATION', 'STAR', 'LINE', 'REGULAR_POLYGON']);
const FRAME_TYPES = new Set(['FRAME', 'GROUP', 'COMPONENT', 'COMPONENT_SET', 'INSTANCE']);
/** Upper bound of nodes one import creates. */
export const MAX_IMPORT_NODES = 20_000;

/** Image fills and vector nodes the converter needs (the service fetches them). */
export function collectFigmaAssets(roots: any[]): { imageRefs: string[]; vectorIds: string[]; nodes: number } {
    const refs = new Set<string>();
    const vectors: string[] = [];
    let nodes = 0;
    const paints = (list: unknown) => {
        if (!Array.isArray(list)) return;
        for (const p of list) if (p?.type === 'IMAGE' && typeof p.imageRef === 'string') refs.add(p.imageRef);
    };
    const walk = (n: any) => {
        if (!n || typeof n !== 'object') return;
        nodes++;
        paints(n.fills);
        paints(n.strokes);
        if (n.styleOverrideTable) for (const st of Object.values<any>(n.styleOverrideTable)) paints(st?.fills);
        if (VECTOR_TYPES.has(n.type)) {
            vectors.push(n.id);
            return; // a boolean operation's children are part of its SVG
        }
        for (const c of n.children ?? []) walk(c);
    };
    for (const r of roots) walk(r);
    return { imageRefs: [...refs], vectorIds: vectors, nodes };
}

export interface FigmaRestBuildInput {
    fileName: string;
    /** CANVAS nodes; their children are the top-level layers. */
    canvases: any[];
    /** imageRef → encoded bytes (PNG / JPEG / GIF / WebP). */
    images: Map<string, Uint8Array>;
    /** Node id → SVG markup. */
    svgs: Map<string, string>;
    /** Put the first canvas on the document's existing first page (a new board) instead of adding a page. */
    reuseFirstPage: boolean;
    /** Prefix of new page names (imports into an existing board: "<file> / "). */
    pagePrefix?: string;
}

export interface FigmaImportReport {
    source_format: 'figma_rest';
    file_name: string;
    pages: number;
    nodes: number;
    by_type: Record<string, number>;
    unsupported: Record<string, number>;
    images: { referenced: number; stored: number; missing: number };
    vectors: { requested: number; converted: number; placeholders: number };
    fonts_substituted: string[];
    property_errors: number;
    warnings: string[];
    page_ids: string[];
}

interface Box { x: number; y: number; width: number; height: number }

const WEIGHT_NAMES: Record<number, string[]> = {
    100: ['Thin'], 200: ['Extra Light', 'ExtraLight'], 300: ['Light'], 400: ['Regular'], 500: ['Medium'],
    600: ['Semi Bold', 'SemiBold'], 700: ['Bold'], 800: ['Extra Bold', 'ExtraBold'], 900: ['Black'],
};

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const rgb = (c: any) => ({ r: num(c?.r), g: num(c?.g), b: num(c?.b) });
const rgba = (c: any) => ({ ...rgb(c), a: num(c?.a, 1) });

/** REST gradient handles (normalized node space) → Plugin API `gradientTransform`. */
export function gradientTransformFromHandles(type: string, handles: { x: number; y: number }[] | undefined): number[][] {
    if (!Array.isArray(handles) || handles.length < 3) return [[1, 0, 0], [0, 1, 0]];
    const [p0, p1, p2] = handles.map((h) => ({ x: num(h?.x), y: num(h?.y) }));
    let c1: { x: number; y: number };
    let c2: { x: number; y: number };
    let t: { x: number; y: number };
    if (type === 'GRADIENT_LINEAR') {
        // Gradient space (0, .5) → p0, (1, .5) → p1, (0, 1) → p2.
        c1 = { x: p1.x - p0.x, y: p1.y - p0.y };
        c2 = { x: 2 * (p2.x - p0.x), y: 2 * (p2.y - p0.y) };
        t = { x: p0.x - 0.5 * c2.x, y: p0.y - 0.5 * c2.y };
    } else {
        // Radial / angular / diamond: (.5, .5) → p0, (1, .5) → p1, (.5, 1) → p2.
        c1 = { x: 2 * (p1.x - p0.x), y: 2 * (p1.y - p0.y) };
        c2 = { x: 2 * (p2.x - p0.x), y: 2 * (p2.y - p0.y) };
        t = { x: p0.x - 0.5 * c1.x - 0.5 * c2.x, y: p0.y - 0.5 * c1.y - 0.5 * c2.y };
    }
    // Invert [[c1.x c2.x t.x] [c1.y c2.y t.y]] (gradient → node) into node → gradient.
    const det = c1.x * c2.y - c2.x * c1.y;
    if (Math.abs(det) < 1e-9) return [[1, 0, 0], [0, 1, 0]];
    const a = c2.y / det, c = -c2.x / det, b = -c1.y / det, d = c1.x / det;
    const e = -(a * t.x + c * t.y), f = -(b * t.x + d * t.y);
    return [[a, c, e], [b, d, f]];
}

/** Converts REST JSON into board nodes inside one engine session. */
class FigmaRestConverter {
    private readonly report: FigmaImportReport;
    private readonly imageHashes = new Map<string, string>();
    private readonly fonts = new Map<string, { family: string; style: string } | null>();
    private created = 0;

    constructor(private readonly figma: any, private readonly graph: any, private readonly input: FigmaRestBuildInput) {
        this.report = {
            source_format: 'figma_rest', file_name: input.fileName, pages: 0, nodes: 0, by_type: {}, unsupported: {},
            images: { referenced: 0, stored: 0, missing: 0 }, vectors: { requested: input.svgs.size, converted: 0, placeholders: 0 },
            fonts_substituted: [], property_errors: 0, warnings: [], page_ids: [],
        };
    }

    private warn(message: string) {
        if (this.report.warnings.length < 50) this.report.warnings.push(message);
    }

    /** Set a property; a value the engine refuses is counted, never fatal. */
    private set(node: any, key: string, value: unknown) {
        if (value === undefined) return;
        try {
            node[key] = value;
        } catch {
            this.report.property_errors++;
        }
    }

    private imageHash(ref: string): string | null {
        if (this.imageHashes.has(ref)) return this.imageHashes.get(ref)!;
        const bytes = this.input.images.get(ref);
        if (!bytes) {
            this.imageHashes.set(ref, null as never);
            this.report.images.missing++;
            return null;
        }
        // Same content hash the engine uses (SHA-1 hex); the bytes travel in the document's image map.
        const hash = createHash('sha1').update(bytes).digest('hex');
        this.graph.images.set(hash, bytes.slice());
        this.imageHashes.set(ref, hash);
        this.report.images.stored++;
        return hash;
    }

    private paint(p: any): any | null {
        if (!p || typeof p !== 'object') return null;
        const common: Record<string, unknown> = { visible: p.visible !== false };
        if (typeof p.blendMode === 'string' && p.blendMode !== 'NORMAL' && p.blendMode !== 'PASS_THROUGH') common.blendMode = p.blendMode;
        switch (p.type) {
            case 'SOLID':
                return { type: 'SOLID', color: rgb(p.color), opacity: Math.min(1, Math.max(0, num(p.opacity, 1) * num(p.color?.a, 1))), ...common };
            case 'GRADIENT_LINEAR':
            case 'GRADIENT_RADIAL':
            case 'GRADIENT_ANGULAR':
            case 'GRADIENT_DIAMOND':
                return {
                    type: p.type, opacity: num(p.opacity, 1), ...common,
                    gradientTransform: gradientTransformFromHandles(p.type, p.gradientHandlePositions),
                    gradientStops: (Array.isArray(p.gradientStops) ? p.gradientStops : []).map((s: any) => ({ position: Math.min(1, Math.max(0, num(s?.position))), color: rgba(s?.color) })),
                };
            case 'IMAGE': {
                this.report.images.referenced++;
                const hash = typeof p.imageRef === 'string' ? this.imageHash(p.imageRef) : null;
                if (!hash) return null;
                const scaleMode = p.scaleMode === 'STRETCH' ? 'CROP' : ['FILL', 'FIT', 'TILE', 'CROP'].includes(p.scaleMode) ? p.scaleMode : 'FILL';
                const out: Record<string, unknown> = { type: 'IMAGE', imageHash: hash, scaleMode, opacity: num(p.opacity, 1), ...common };
                if (Array.isArray(p.imageTransform) && scaleMode === 'CROP') out.imageTransform = p.imageTransform;
                if (scaleMode === 'TILE' && typeof p.scalingFactor === 'number') out.scalingFactor = p.scalingFactor;
                if (typeof p.rotation === 'number' && p.rotation) out.rotation = p.rotation;
                if (p.filters && typeof p.filters === 'object') out.filters = p.filters;
                return out;
            }
            default:
                this.count('unsupported', `paint:${String(p.type)}`);
                return null;
        }
    }

    private paints(list: unknown): any[] {
        if (!Array.isArray(list)) return [];
        return list.map((p) => this.paint(p)).filter(Boolean);
    }

    private effects(list: unknown): any[] {
        if (!Array.isArray(list)) return [];
        const out: any[] = [];
        for (const e of list) {
            if (e?.type === 'DROP_SHADOW' || e?.type === 'INNER_SHADOW') {
                out.push({
                    type: e.type, color: rgba(e.color), offset: { x: num(e.offset?.x), y: num(e.offset?.y) }, radius: Math.max(0, num(e.radius)),
                    spread: num(e.spread), visible: e.visible !== false, blendMode: typeof e.blendMode === 'string' ? e.blendMode : 'NORMAL',
                    ...(e.type === 'DROP_SHADOW' ? { showShadowBehindNode: !!e.showShadowBehindNode } : {}),
                });
            } else if (e?.type === 'LAYER_BLUR' || e?.type === 'BACKGROUND_BLUR') {
                out.push({ type: e.type, radius: Math.max(0, num(e.radius)), visible: e.visible !== false });
            } else if (e?.type) {
                this.count('unsupported', `effect:${String(e.type)}`);
            }
        }
        return out;
    }

    private count(bucket: 'by_type' | 'unsupported', key: string) {
        this.report[bucket][key] = (this.report[bucket][key] ?? 0) + 1;
    }

    /** Shared visual properties: fills, strokes, effects, corners, opacity, visibility. */
    private applyVisuals(node: any, rest: any, opts: { fills?: boolean } = {}) {
        if (opts.fills !== false) this.set(node, 'fills', this.paints(rest.fills));
        if (Array.isArray(rest.strokes) && rest.strokes.length) {
            this.set(node, 'strokes', this.paints(rest.strokes));
            this.set(node, 'strokeWeight', typeof rest.strokeWeight === 'number' ? rest.strokeWeight : undefined);
            this.set(node, 'strokeAlign', ['INSIDE', 'OUTSIDE', 'CENTER'].includes(rest.strokeAlign) ? rest.strokeAlign : undefined);
            if (Array.isArray(rest.strokeDashes) && rest.strokeDashes.length) this.set(node, 'dashPattern', rest.strokeDashes);
            if (rest.individualStrokeWeights) {
                const w = rest.individualStrokeWeights;
                this.set(node, 'strokeTopWeight', num(w.top));
                this.set(node, 'strokeRightWeight', num(w.right));
                this.set(node, 'strokeBottomWeight', num(w.bottom));
                this.set(node, 'strokeLeftWeight', num(w.left));
            }
            if (typeof rest.strokeCap === 'string' && rest.strokeCap !== 'NONE') this.set(node, 'strokeCap', rest.strokeCap);
            if (typeof rest.strokeJoin === 'string') this.set(node, 'strokeJoin', rest.strokeJoin);
        } else if ('strokes' in node) {
            this.set(node, 'strokes', []);
        }
        if (Array.isArray(rest.effects) && rest.effects.length) this.set(node, 'effects', this.effects(rest.effects));
        if (Array.isArray(rest.rectangleCornerRadii) && rest.rectangleCornerRadii.length === 4) {
            const [tl, tr, br, bl] = rest.rectangleCornerRadii.map((v: unknown) => num(v));
            this.set(node, 'topLeftRadius', tl);
            this.set(node, 'topRightRadius', tr);
            this.set(node, 'bottomRightRadius', br);
            this.set(node, 'bottomLeftRadius', bl);
        } else if (typeof rest.cornerRadius === 'number' && rest.cornerRadius > 0) {
            this.set(node, 'cornerRadius', rest.cornerRadius);
        }
        if (typeof rest.cornerSmoothing === 'number' && rest.cornerSmoothing > 0) this.set(node, 'cornerSmoothing', rest.cornerSmoothing);
        if (typeof rest.opacity === 'number' && rest.opacity < 1) this.set(node, 'opacity', rest.opacity);
        if (typeof rest.blendMode === 'string' && !['PASS_THROUGH', 'NORMAL'].includes(rest.blendMode)) this.set(node, 'blendMode', rest.blendMode);
    }

    private applyAutoLayout(frame: any, rest: any) {
        if (rest.layoutMode !== 'HORIZONTAL' && rest.layoutMode !== 'VERTICAL') return;
        this.set(frame, 'layoutMode', rest.layoutMode);
        if (rest.layoutWrap === 'WRAP') this.set(frame, 'layoutWrap', 'WRAP');
        this.set(frame, 'itemSpacing', num(rest.itemSpacing));
        if (typeof rest.counterAxisSpacing === 'number') this.set(frame, 'counterAxisSpacing', rest.counterAxisSpacing);
        for (const side of ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft']) this.set(frame, side, num(rest[side]));
        if (['MIN', 'CENTER', 'MAX', 'SPACE_BETWEEN'].includes(rest.primaryAxisAlignItems)) this.set(frame, 'primaryAxisAlignItems', rest.primaryAxisAlignItems);
        if (['MIN', 'CENTER', 'MAX', 'BASELINE'].includes(rest.counterAxisAlignItems)) this.set(frame, 'counterAxisAlignItems', rest.counterAxisAlignItems);
        if (typeof rest.itemReverseZIndex === 'boolean') this.set(frame, 'itemReverseZIndex', rest.itemReverseZIndex);
        if (typeof rest.strokesIncludedInLayout === 'boolean') this.set(frame, 'strokesIncludedInLayout', rest.strokesIncludedInLayout);
        // Hug vs fixed per axis: the frame's own layoutSizing* (newer files), else the axis sizing modes, else fixed (keeps the REST size).
        const horizontal = rest.layoutMode === 'HORIZONTAL';
        const hugW = rest.layoutSizingHorizontal ? rest.layoutSizingHorizontal === 'HUG' : (horizontal ? rest.primaryAxisSizingMode : rest.counterAxisSizingMode) === 'AUTO';
        const hugH = rest.layoutSizingVertical ? rest.layoutSizingVertical === 'HUG' : (horizontal ? rest.counterAxisSizingMode : rest.primaryAxisSizingMode) === 'AUTO';
        this.set(frame, 'primaryAxisSizingMode', (horizontal ? hugW : hugH) ? 'AUTO' : 'FIXED');
        this.set(frame, 'counterAxisSizingMode', (horizontal ? hugH : hugW) ? 'AUTO' : 'FIXED');
    }

    /** Child settings inside an auto-layout parent (after the child is appended). */
    private applyChildLayout(node: any, rest: any) {
        if (rest.layoutPositioning === 'ABSOLUTE') this.set(node, 'layoutPositioning', 'ABSOLUTE');
        if (rest.layoutAlign === 'STRETCH') this.set(node, 'layoutAlign', 'STRETCH');
        if (typeof rest.layoutGrow === 'number' && rest.layoutGrow > 0) this.set(node, 'layoutGrow', rest.layoutGrow);
        if (['FIXED', 'HUG', 'FILL'].includes(rest.layoutSizingHorizontal)) this.set(node, 'layoutSizingHorizontal', rest.layoutSizingHorizontal);
        if (['FIXED', 'HUG', 'FILL'].includes(rest.layoutSizingVertical)) this.set(node, 'layoutSizingVertical', rest.layoutSizingVertical);
    }

    private async loadFont(family: string, weight: number, italic: boolean, postScript?: string): Promise<{ family: string; style: string }> {
        const key = `${family}|${weight}|${italic}|${postScript ?? ''}`;
        const cached = this.fonts.get(key);
        if (cached) return cached;
        const base = WEIGHT_NAMES[Math.round(weight / 100) * 100] ?? ['Regular'];
        const styles = new Set<string>();
        const psStyle = postScript?.includes('-') ? postScript.split('-').pop()!.replace(/([a-z])([A-Z])/g, '$1 $2') : null;
        if (psStyle) styles.add(psStyle);
        for (const b of base) styles.add(italic ? (b === 'Regular' ? 'Italic' : `${b} Italic`) : b);
        const tryLoad = async (f: string, s: string) => {
            try {
                await this.figma.loadFontAsync({ family: f, style: s });
                return { family: f, style: s };
            } catch {
                return null;
            }
        };
        let font: { family: string; style: string } | null = null;
        for (const s of styles) if (!font) font = await tryLoad(family, s);
        if (!font) {
            for (const s of styles) if (!font) font = await tryLoad('Inter', s);
            font ??= await tryLoad('Inter', 'Regular');
            font ??= { family: 'Inter', style: 'Regular' };
            const label = `${family} ${[...styles][0]}`;
            if (!this.report.fonts_substituted.includes(label) && this.report.fonts_substituted.length < 50) this.report.fonts_substituted.push(label);
        }
        this.fonts.set(key, font);
        return font;
    }

    private async buildText(rest: any, parent: any, rel: Box) {
        const node = this.figma.createText();
        parent.appendChild(node);
        const st = rest.style ?? {};
        const font = await this.loadFont(typeof st.fontFamily === 'string' ? st.fontFamily : 'Inter', num(st.fontWeight, 400), !!st.italic, st.fontPostScriptName);
        this.set(node, 'fontName', font);
        this.set(node, 'characters', typeof rest.characters === 'string' ? rest.characters : '');
        if (typeof st.fontSize === 'number' && st.fontSize > 0) this.set(node, 'fontSize', st.fontSize);
        if (typeof st.letterSpacing === 'number' && st.letterSpacing) this.set(node, 'letterSpacing', { unit: 'PIXELS', value: st.letterSpacing });
        if (st.lineHeightUnit === 'PIXELS' && typeof st.lineHeightPx === 'number') this.set(node, 'lineHeight', { unit: 'PIXELS', value: st.lineHeightPx });
        else if (st.lineHeightUnit === 'FONT_SIZE_%' && typeof st.lineHeightPercentFontSize === 'number') this.set(node, 'lineHeight', { unit: 'PERCENT', value: st.lineHeightPercentFontSize });
        if (['LEFT', 'CENTER', 'RIGHT', 'JUSTIFIED'].includes(st.textAlignHorizontal)) this.set(node, 'textAlignHorizontal', st.textAlignHorizontal);
        if (['TOP', 'CENTER', 'BOTTOM'].includes(st.textAlignVertical)) this.set(node, 'textAlignVertical', st.textAlignVertical);
        if (['UPPER', 'LOWER', 'TITLE', 'SMALL_CAPS', 'SMALL_CAPS_FORCED'].includes(st.textCase)) this.set(node, 'textCase', st.textCase);
        if (['UNDERLINE', 'STRIKETHROUGH'].includes(st.textDecoration)) this.set(node, 'textDecoration', st.textDecoration);
        if (typeof st.paragraphSpacing === 'number' && st.paragraphSpacing) this.set(node, 'paragraphSpacing', st.paragraphSpacing);
        this.applyVisuals(node, rest);
        await this.applyTextRuns(node, rest);
        const resize = st.textAutoResize ?? rest.textAutoResize ?? 'NONE';
        if (resize === 'WIDTH_AND_HEIGHT') {
            this.set(node, 'textAutoResize', 'WIDTH_AND_HEIGHT');
        } else {
            try { node.resize(Math.max(rel.width, 1), Math.max(rel.height, 1)); } catch { this.report.property_errors++; }
            this.set(node, 'textAutoResize', resize === 'HEIGHT' ? 'HEIGHT' : resize === 'TRUNCATE' ? 'TRUNCATE' : 'NONE');
        }
        this.set(node, 'x', rel.x);
        this.set(node, 'y', rel.y);
        return node;
    }

    /** Mixed styles inside one text: runs of characterStyleOverrides → range setters. */
    private async applyTextRuns(node: any, rest: any) {
        const ids: number[] = Array.isArray(rest.characterStyleOverrides) ? rest.characterStyleOverrides : [];
        const table = rest.styleOverrideTable ?? {};
        if (!ids.length || !Object.keys(table).length) return;
        const base = rest.style ?? {};
        const length = typeof rest.characters === 'string' ? rest.characters.length : 0;
        let start = 0;
        for (let i = 1; i <= ids.length; i++) {
            if (i < ids.length && ids[i] === ids[start]) continue;
            const style = table[String(ids[start])];
            const end = Math.min(i, length);
            if (style && ids[start] !== 0 && end > start) {
                try {
                    if (style.fontFamily || style.fontWeight || style.italic !== undefined) {
                        const f = await this.loadFont(style.fontFamily ?? base.fontFamily ?? 'Inter', num(style.fontWeight ?? base.fontWeight, 400), !!(style.italic ?? base.italic), style.fontPostScriptName);
                        node.setRangeFontName(start, end, f);
                    }
                    if (typeof style.fontSize === 'number') node.setRangeFontSize(start, end, style.fontSize);
                    if (Array.isArray(style.fills)) node.setRangeFills(start, end, this.paints(style.fills));
                    if (['UNDERLINE', 'STRIKETHROUGH', 'NONE'].includes(style.textDecoration)) node.setRangeTextDecoration(start, end, style.textDecoration);
                } catch {
                    this.report.property_errors++;
                }
            }
            start = i;
        }
    }

    private boxOf(rest: any): Box | null {
        const b = rest.absoluteBoundingBox;
        if (!b || typeof b.x !== 'number') return null;
        return { x: b.x, y: b.y, width: Math.max(num(b.width), 0), height: Math.max(num(b.height), 0) };
    }

    private async build(rest: any, parent: any, parentBox: Box, inAutoLayout: boolean): Promise<void> {
        if (!rest || typeof rest !== 'object') return;
        if (this.created >= MAX_IMPORT_NODES) {
            if (this.created === MAX_IMPORT_NODES) this.warn(`Stopped after ${MAX_IMPORT_NODES} layers; the rest of the file was not imported.`);
            this.created++;
            return;
        }
        const type = String(rest.type);
        const box = this.boxOf(rest) ?? { x: parentBox.x, y: parentBox.y, width: 1, height: 1 };
        const rel: Box = { x: box.x - parentBox.x, y: box.y - parentBox.y, width: box.width, height: box.height };
        // Inside auto layout the parent's layout decides; the REST position is still written so the layer starts in place.
        const place = (node: any) => { this.set(node, 'x', rel.x); this.set(node, 'y', rel.y); };
        const common = (node: any) => {
            this.set(node, 'name', typeof rest.name === 'string' ? rest.name.slice(0, 500) : undefined);
            if (rest.visible === false) this.set(node, 'visible', false);
            if (rest.locked === true) this.set(node, 'locked', true);
            this.created++;
            this.report.nodes++;
            this.count('by_type', type);
        };
        const resize = (node: any) => {
            try { node.resize(Math.max(rel.width, 0.01), Math.max(rel.height, 0.01)); } catch { this.report.property_errors++; }
        };

        const basic = VECTOR_TYPES.has(type) || ['RECTANGLE', 'ELLIPSE', 'TEXT'].includes(type);
        const otherWithContent = !basic && (Array.isArray(rest.children) || (typeof rest.characters === 'string' && rest.characters.trim() !== ''));
        if (FRAME_TYPES.has(type) || type === 'SECTION' || otherWithContent) {
            const isSection = type === 'SECTION';
            let node: any;
            try { node = isSection && this.figma.createSection ? this.figma.createSection() : this.figma.createFrame(); } catch { node = this.figma.createFrame(); }
            parent.appendChild(node);
            common(node);
            if (!FRAME_TYPES.has(type) && !isSection) this.count('unsupported', `${type} (as frame)`);
            if (isSection) {
                try { node.resizeWithoutConstraints ? node.resizeWithoutConstraints(Math.max(rel.width, 1), Math.max(rel.height, 1)) : node.resize(Math.max(rel.width, 1), Math.max(rel.height, 1)); } catch { this.report.property_errors++; }
                this.set(node, 'fills', this.paints(rest.fills));
            } else {
                resize(node);
                this.applyVisuals(node, rest, { fills: true });
                this.set(node, 'clipsContent', typeof rest.clipsContent === 'boolean' ? rest.clipsContent : type !== 'GROUP');
                this.applyAutoLayout(node, rest);
            }
            place(node);
            if (inAutoLayout) this.applyChildLayout(node, rest);
            const childAuto = !isSection && (rest.layoutMode === 'HORIZONTAL' || rest.layoutMode === 'VERTICAL');
            for (const child of rest.children ?? []) await this.build(child, node, box, childAuto);
            if (typeof rest.characters === 'string' && rest.characters.trim() && !(rest.children ?? []).length) {
                // FigJam stickies / shapes with text: keep the words as a text layer.
                const text = { ...rest, type: 'TEXT', name: 'Text', fills: [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }], strokes: [], effects: [], rectangleCornerRadii: undefined, cornerRadius: 0, opacity: 1 };
                await this.buildText(text, node, { x: 16, y: 16, width: Math.max(box.width - 32, 1), height: Math.max(box.height - 32, 1) });
            }
            return;
        }

        if (type === 'TEXT') {
            const node = await this.buildText(rest, parent, rel);
            common(node);
            if (inAutoLayout) this.applyChildLayout(node, rest);
            return;
        }

        if (type === 'RECTANGLE' || type === 'ELLIPSE') {
            const node = type === 'RECTANGLE' ? this.figma.createRectangle() : this.figma.createEllipse();
            parent.appendChild(node);
            common(node);
            resize(node);
            this.applyVisuals(node, rest);
            place(node);
            if (inAutoLayout) this.applyChildLayout(node, rest);
            return;
        }

        if (VECTOR_TYPES.has(type)) {
            const svg = this.input.svgs.get(rest.id);
            let node: any = null;
            if (svg) {
                try {
                    node = this.figma.createNodeFromSvg(svg);
                    parent.appendChild(node);
                    this.set(node, 'fills', []);
                    this.set(node, 'clipsContent', false);
                    resize(node);
                    this.report.vectors.converted++;
                } catch {
                    node = null;
                }
            }
            if (!node) {
                // No SVG (Figma rendered nothing, or the export failed): a placeholder with the layer's paints.
                node = type === 'LINE' ? this.figma.createLine() : this.figma.createRectangle();
                parent.appendChild(node);
                if (type === 'LINE') { try { node.resize(Math.max(rel.width, 0.01), 0); } catch { this.report.property_errors++; } } else resize(node);
                this.applyVisuals(node, rest);
                this.report.vectors.placeholders++;
            }
            common(node);
            if (typeof rest.opacity === 'number' && rest.opacity < 1) this.set(node, 'opacity', rest.opacity);
            place(node);
            if (inAutoLayout) this.applyChildLayout(node, rest);
            return;
        }

        this.count('unsupported', type);
    }

    async run(): Promise<FigmaImportReport> {
        const pages = this.input.canvases;
        for (let i = 0; i < pages.length; i++) {
            const canvas = pages[i];
            let page: any;
            if (i === 0 && this.input.reuseFirstPage) page = this.figma.root.children[0];
            if (!page) page = this.figma.createPage();
            this.set(page, 'name', `${this.input.pagePrefix ?? ''}${typeof canvas?.name === 'string' ? canvas.name : `Page ${i + 1}`}`.slice(0, 200));
            if (canvas?.backgroundColor) this.set(page, 'backgrounds', [{ type: 'SOLID', color: rgb(canvas.backgroundColor), opacity: num(canvas.backgroundColor.a, 1) }]);
            try { await this.figma.setCurrentPageAsync(page); } catch { /* createX then appendChild still places nodes */ }
            const origin: Box = { x: 0, y: 0, width: 0, height: 0 };
            for (const child of canvas?.children ?? []) await this.build(child, page, origin, false);
            this.report.pages++;
            this.report.page_ids.push(page.id);
        }
        return this.report;
    }
}

/**
 * Build the REST JSON into the session's document. `figmaApiClass` is the engine's `FigmaAPI` (loaded by
 * HeadlessBoardEngine); the API instance gets a fetch that refuses everything (the converter never needs the network).
 */
export async function buildFromFigmaRest(s: BoardSession, figmaApiClass: any, input: FigmaRestBuildInput): Promise<FigmaImportReport> {
    const figma = new figmaApiClass(s.editor.graph, { fetch: async () => { throw new Error('Network access is not available during import'); } });
    return new FigmaRestConverter(figma, s.graph, input).run();
}

/**
 * `/v1/files/:key/nodes?ids=` answer → canvases for the converter: each requested node is placed on one page (a
 * requested CANVAS keeps its own children and name).
 */
export function canvasesFromNodesResponse(body: any, nodeId: string, fileName: string): any[] {
    const entry = body?.nodes?.[nodeId];
    const doc = entry?.document;
    if (!doc) return [];
    if (doc.type === 'CANVAS') return [doc];
    if (doc.type === 'DOCUMENT') return (doc.children ?? []).filter((c: any) => c?.type === 'CANVAS');
    return [{ type: 'CANVAS', name: typeof doc.name === 'string' ? doc.name : fileName, children: [doc] }];
}
