import { BoardKind } from 'generated/prisma';
import type { BoardSession } from './headless-board-engine';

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

/** FigJam-like sticky palette (21 §17: palette tokens; stored as plain colours, readable in both themes). */
export const STICKY_COLORS: Record<string, { r: number; g: number; b: number }> = {
    yellow: { r: 1, g: 0.851, b: 0.4 },
    blue: { r: 0.659, g: 0.855, b: 1 },
    green: { r: 0.702, g: 0.925, b: 0.69 },
    pink: { r: 1, g: 0.733, b: 0.824 },
    orange: { r: 1, g: 0.769, b: 0.533 },
    purple: { r: 0.835, g: 0.757, b: 1 },
    gray: { r: 0.898, g: 0.898, b: 0.898 },
};

/** Place a sticky note centred on (x, y) inside `parentId` with `text`. Returns its id. */
export async function addSticky(s: BoardSession, parentId: string, x: number, y: number, text: string, color: keyof typeof STICKY_COLORS | string = 'yellow') {
    const sticky = s.editor.createStickyNote(parentId, { x, y });
    const rgb = STICKY_COLORS[color] ?? STICKY_COLORS.yellow;
    s.editor.setStickyColor([sticky.id], { ...rgb, a: 1 });
    const body = (sticky.childIds as string[]).map((id) => s.graph.getNode(id)).find((n: any) => n?.type === 'TEXT' && n.name !== 'Author');
    if (body && text) await s.run('set_text', { id: body.id, text });
    return sticky.id as string;
}

async function addText(s: BoardSession, text: string, x: number, y: number, opts: { parent_id?: string; size?: number; name?: string } = {}) {
    const node = await s.run('create_shape', { type: 'TEXT', x, y, name: opts.name ?? text.slice(0, 40), ...(opts.parent_id ? { parent_id: opts.parent_id } : {}) });
    await s.run('set_text', { id: node.id, text });
    if (opts.size) await s.run('update_node', { id: node.id, font_size: opts.size }).catch(() => undefined);
    return node.id as string;
}

async function section(s: BoardSession, name: string, x: number, y: number, width: number, height: number, fill?: string) {
    const node = await s.run('create_shape', { type: 'SECTION', x, y, width, height, name });
    if (fill) await s.run('set_fill', { id: node.id, color: fill });
    return node.id as string;
}

async function frame(s: BoardSession, name: string, x: number, y: number, width: number, height: number) {
    const node = await s.run('create_shape', { type: 'FRAME', x, y, width, height, name });
    await s.run('set_fill', { id: node.id, color: '#FFFFFF' });
    return node.id as string;
}

async function rect(s: BoardSession, parent: string, x: number, y: number, width: number, height: number, color: string, radius = 8, name = 'Block') {
    const node = await s.run('create_shape', { type: 'RECTANGLE', x, y, width, height, parent_id: parent, name });
    await s.run('set_fill', { id: node.id, color });
    await s.run('set_radius', { id: node.id, radius }).catch(() => undefined);
    return node.id as string;
}

export const BUILTIN_TEMPLATES: BuiltinTemplate[] = [
    { key: 'blank-whiteboard', name: 'Blank whiteboard', description: 'An empty infinite canvas.', kind: BoardKind.WHITEBOARD, category: 'Basics' },
    { key: 'blank-diagram', name: 'Blank diagram', description: 'An empty canvas for diagrams.', kind: BoardKind.DIAGRAM, category: 'Basics' },
    { key: 'blank-design', name: 'Blank design file', description: 'An empty design file.', kind: BoardKind.DESIGN, category: 'Basics' },
    {
        key: 'brainstorm', name: 'Brainstorm', description: 'A prompt and room for ideas on sticky notes.', kind: BoardKind.WHITEBOARD, category: 'Ideation', featured: true,
        seed: async (s) => {
            const page = s.graph.getPages()[0].id;
            await addText(s, 'What could we try next?', 0, -120, { size: 40, name: 'Prompt' });
            const area = await section(s, 'Ideas', 0, 0, 1040, 560, '#FFF8E1');
            const ideas = ['Faster onboarding', 'Weekly demo', 'Customer interviews', 'Self-serve billing', 'Template gallery', 'Dark mode'];
            for (let i = 0; i < ideas.length; i++) await addSticky(s, area, 160 + (i % 3) * 320, 160 + Math.floor(i / 3) * 280, ideas[i], (['yellow', 'blue', 'green', 'pink', 'orange', 'purple'] as const)[i]);
            void page;
        },
    },
    {
        key: 'retrospective', name: 'Retrospective', description: 'Went well, to improve and action items.', kind: BoardKind.WHITEBOARD, category: 'Meetings', featured: true,
        seed: async (s) => {
            await addText(s, 'Sprint retrospective', 0, -120, { size: 40, name: 'Title' });
            const cols: [string, string, string][] = [['Went well', '#E8F5E9', 'green'], ['To improve', '#FFF3E0', 'orange'], ['Action items', '#E3F2FD', 'blue']];
            for (let i = 0; i < cols.length; i++) {
                const id = await section(s, cols[i][0], i * 560, 0, 520, 720, cols[i][1]);
                await addSticky(s, id, 140, 160, i === 0 ? 'Shipped on time' : i === 1 ? 'Too many meetings' : 'Pair on reviews', cols[i][2]);
            }
        },
    },
    {
        key: 'kanban', name: 'Kanban', description: 'To do, doing and done columns.', kind: BoardKind.WHITEBOARD, category: 'Planning',
        seed: async (s) => {
            const cols = ['To do', 'Doing', 'Done'];
            for (let i = 0; i < cols.length; i++) {
                const id = await section(s, cols[i], i * 440, 0, 400, 800, '#F5F5F5');
                await addSticky(s, id, 200, 160, `${cols[i]} item`, i === 2 ? 'green' : 'yellow');
            }
        },
    },
    {
        key: 'swot', name: 'SWOT analysis', description: 'Strengths, weaknesses, opportunities, threats.', kind: BoardKind.WHITEBOARD, category: 'Strategy',
        seed: async (s) => {
            const q: [string, string][] = [['Strengths', '#E8F5E9'], ['Weaknesses', '#FFEBEE'], ['Opportunities', '#E3F2FD'], ['Threats', '#FFF3E0']];
            for (let i = 0; i < 4; i++) await section(s, q[i][0], (i % 2) * 620, Math.floor(i / 2) * 520, 600, 500, q[i][1]);
        },
    },
    {
        key: 'flowchart', name: 'Flowchart', description: 'A process flow drawn from diagram code.', kind: BoardKind.DIAGRAM, category: 'Flow', featured: true,
        seed: async (s) => {
            await s.run('import_mermaid', { mermaid: 'flowchart LR\n  A[Order received] --> B{In stock?}\n  B -->|Yes| C[Pack order]\n  B -->|No| D[Backorder]\n  C --> E[Ship]\n  D --> E', x: 0, y: 0 });
        },
    },
    {
        key: 'architecture', name: 'System architecture', description: 'Clients, services and data stores.', kind: BoardKind.DIAGRAM, category: 'Engineering', featured: true,
        seed: async (s) => {
            await s.run('import_mermaid', {
                // No subgraphs: the Mermaid layout (ELK) of OpenPencil 0.19 rejects nested hierarchies.
                mermaid: 'flowchart LR\n  W[Web app] --> G[API gateway]\n  M[Mobile app] --> G\n  G --> S[Service]\n  S --> Q[(Queue)]\n  S --> DB[(Postgres)]\n  S --> C[(Redis)]',
                x: 0, y: 0,
            });
        },
    },
    {
        key: 'user-flow', name: 'User flow', description: 'Screens and decisions of a user journey.', kind: BoardKind.DIAGRAM, category: 'Product',
        seed: async (s) => {
            await s.run('import_mermaid', { mermaid: 'flowchart TD\n  A([Landing]) --> B[Sign up]\n  B --> C{Email verified?}\n  C -->|Yes| D[Onboarding]\n  C -->|No| E[Resend email]\n  E --> C\n  D --> F([Dashboard])', x: 0, y: 0 });
        },
    },
    {
        key: 'wireframe', name: 'Web wireframe', description: 'A desktop page with header, hero and cards.', kind: BoardKind.DESIGN, category: 'Wireframes', featured: true,
        seed: async (s) => {
            const f = await frame(s, 'Desktop — Home', 0, 0, 1440, 1024);
            await rect(s, f, 0, 0, 1440, 72, '#F1F3F5', 0, 'Header');
            await rect(s, f, 120, 140, 1200, 360, '#E9ECEF', 16, 'Hero');
            for (let i = 0; i < 3; i++) await rect(s, f, 120 + i * 410, 560, 380, 260, '#F8F9FA', 12, `Card ${i + 1}`);
            await addText(s, 'Logo', 32, 22, { parent_id: f, size: 20 });
            await addText(s, 'Headline goes here', 180, 260, { parent_id: f, size: 48 });
        },
    },
    {
        key: 'mobile-app', name: 'Mobile app', description: 'Three phone screens to start a flow.', kind: BoardKind.DESIGN, category: 'Wireframes',
        seed: async (s) => {
            const names = ['Welcome', 'Sign in', 'Home'];
            for (let i = 0; i < 3; i++) {
                const f = await frame(s, `iPhone — ${names[i]}`, i * 460, 0, 390, 844);
                await rect(s, f, 24, 700, 342, 56, '#228BE6', 12, 'Primary button');
                await addText(s, names[i], 24, 96, { parent_id: f, size: 32 });
            }
        },
    },
];

export const templateByKey = (key: string) => BUILTIN_TEMPLATES.find((t) => t.key === key);
