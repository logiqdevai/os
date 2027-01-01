export interface ExElement {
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
