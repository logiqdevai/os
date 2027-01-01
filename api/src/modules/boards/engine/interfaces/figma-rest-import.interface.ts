export interface FigmaUrlRef {
    fileKey: string;
    /** `1:2` form (the URL's `node-id=1-2`), or null for the whole file. */
    nodeId: string | null;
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

export interface Box { x: number; y: number; width: number; height: number }
