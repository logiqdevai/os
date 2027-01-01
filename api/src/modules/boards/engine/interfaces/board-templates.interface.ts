import { BoardKind } from 'generated/prisma';
import { BoardSession } from './headless-board-engine.interface';

/**
 * 21 §4 — built-in templates per kind. Each one seeds a new board's document with real, editable nodes through the
 * headless engine (sections, sticky notes, Mermaid diagrams, frames). Organization templates are boards flagged
 * `is_template` and are copied instead.
 */
export interface BuiltinTemplate {
    key: string;
    name: string;
    description: string;
    kind: BoardKind;
    category: string;
    featured?: boolean;
    seed?: (s: BoardSession) => Promise<void>;
}

export interface LabelOpts { parent?: string; size?: number; weight?: number; color?: string; width?: number; align?: 'LEFT' | 'CENTER' | 'RIGHT'; name?: string }

export interface BoxOpts { parent?: string; radius?: number; stroke?: string; name?: string; text?: string; size?: number; weight?: number; textColor?: string; type?: 'RECTANGLE' | 'ELLIPSE'; align?: 'LEFT' | 'CENTER' }
