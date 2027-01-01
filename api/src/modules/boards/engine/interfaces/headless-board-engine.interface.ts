export interface EngineModules {
    core: any;
    figmaApi: any;
    tools: any;
    sceneGraph: any;
    collab: any;
    fig: any;
    io: any;
    library: any;
}

/** OpenPencil tool names the boards API exposes. Read tools need VIEWER, the others EDITOR (21 §20–21). */
export interface BoardToolInfo {
    name: string;
    description: string;
    mutates: boolean;
    input_schema: unknown;
}

export interface BoardSession {
    /** OpenPencil editor (headless). */
    editor: any;
    /** Run one OpenPencil tool by name with validated args. */
    run(name: string, args?: Record<string, unknown>): Promise<any>;
    /** The graph of the session (pages, nodes). */
    readonly graph: any;
}

/** IO registry export formats the boards API offers (21 §15). */
export type EngineExportFormat = 'fig' | 'svg' | 'png' | 'jpg' | 'webp' | 'pdf' | 'pptx' | 'drawio' | 'html' | 'tailwind-jsx' | 'jsx';

export interface EngineExportResult {
    data: Uint8Array;
    mimeType: string;
    extension: string;
    warnings: string[];
}

export interface DocumentDescription {
    pages: { id: string; name: string; index: number; frames: { id: string; name: string; type: string; width: number; height: number }[] }[];
    entries: { page_key: string; node_id: string; node_type: string; name: string | null; text: string | null }[];
    node_count: number;
    outline: string;
}
