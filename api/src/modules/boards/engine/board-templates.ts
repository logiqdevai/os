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

// --- Layout helpers for the richer templates ------------------------------------------------------------------

interface LabelOpts { parent?: string; size?: number; weight?: number; color?: string; width?: number; align?: 'LEFT' | 'CENTER' | 'RIGHT'; name?: string }

/** A text layer; with `width` it wraps at that width (auto height) and can be centred. */
async function label(s: BoardSession, text: string, x: number, y: number, o: LabelOpts = {}) {
    const node = await s.run('create_shape', { type: 'TEXT', x, y, name: o.name ?? text.slice(0, 40), ...(o.parent ? { parent_id: o.parent } : {}) });
    await s.run('set_text', { id: node.id, text });
    const upd: Record<string, unknown> = { id: node.id };
    if (o.size) upd.font_size = o.size;
    if (o.weight) upd.font_weight = o.weight;
    if (o.width) upd.width = o.width;
    if (Object.keys(upd).length > 1) await s.run('update_node', upd).catch(() => undefined);
    if (o.width || o.align) await s.run('set_text_properties', { id: node.id, ...(o.width ? { auto_resize: 'HEIGHT' } : {}), ...(o.align ? { align_horizontal: o.align } : {}) }).catch(() => undefined);
    if (o.color) await s.run('set_fill', { id: node.id, color: o.color }).catch(() => undefined);
    return node.id as string;
}

interface BoxOpts { parent?: string; radius?: number; stroke?: string; name?: string; text?: string; size?: number; weight?: number; textColor?: string; type?: 'RECTANGLE' | 'ELLIPSE'; align?: 'LEFT' | 'CENTER' }

/** A filled rectangle (or ellipse) with an optional label: centred, or left-aligned with `align: 'LEFT'` (always vertically centred). */
async function box(s: BoardSession, x: number, y: number, w: number, h: number, fill: string, o: BoxOpts = {}) {
    const node = await s.run('create_shape', { type: o.type ?? 'RECTANGLE', x, y, width: w, height: h, name: o.name ?? o.text?.slice(0, 40) ?? 'Box', ...(o.parent ? { parent_id: o.parent } : {}) });
    await s.run('set_fill', { id: node.id, color: fill });
    if (o.type !== 'ELLIPSE' && o.radius !== 0) await s.run('set_radius', { id: node.id, radius: o.radius ?? 8 }).catch(() => undefined);
    if (o.stroke) await s.run('set_stroke', { id: node.id, color: o.stroke, weight: 1 }).catch(() => undefined);
    if (o.text) {
        const size = o.size ?? 16;
        const lines = o.text.split('\n').length;
        const left = o.align === 'LEFT';
        await label(s, o.text, x + (left ? 16 : 8), y + h / 2 - (size * 1.25 * lines) / 2, { parent: o.parent, size, weight: o.weight, color: o.textColor ?? '#1F2328', width: w - (left ? 32 : 16), align: left ? 'LEFT' : 'CENTER' });
    }
    return node.id as string;
}

/** A connector between two layers. */
async function connect(s: BoardSession, from: string, to: string, o: { label?: string; end?: string; type?: 'ELBOWED' | 'STRAIGHT' | 'CURVED'; color?: string } = {}) {
    const node = await s.run('create_connector', { start: { id: from }, end: { id: to }, line_type: o.type ?? 'ELBOWED', end_cap: o.end ?? 'ARROW_LINES', ...(o.label ? { label: o.label } : {}) });
    if (o.color && node?.id) await s.run('set_stroke', { id: node.id, color: o.color, weight: 2 }).catch(() => undefined);
    return node?.id as string;
}

/** A free arrow between two page points (sequence-diagram messages). */
async function arrow(s: BoardSession, x1: number, y1: number, x2: number, y2: number, o: { label?: string; dashed?: boolean; end?: string } = {}) {
    const node = await s.run('create_connector', { start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, line_type: 'STRAIGHT', end_cap: o.end ?? 'ARROW_LINES', ...(o.label ? { label: o.label } : {}) });
    if (o.dashed && node?.id) dash(s, node.id, [8, 6]);
    return node?.id as string;
}

/** Dash every stroke of a layer. */
function dash(s: BoardSession, id: string, pattern: number[]) {
    const n = s.graph.getNode(id);
    if (n?.strokes?.length) s.graph.updateNode(id, { strokes: n.strokes.map((st: any) => ({ ...st, dashPattern: pattern })) });
}

/** A section with a solid fill (light tint) and stickies laid out in a grid inside it. */
async function stickyGrid(s: BoardSession, parent: string, items: string[], color: string, o: { x0?: number; y0?: number; cols?: number; gap?: number } = {}) {
    const cols = o.cols ?? 2;
    const gap = o.gap ?? 260;
    for (let i = 0; i < items.length; i++) await addSticky(s, parent, (o.x0 ?? 160) + (i % cols) * gap, (o.y0 ?? 180) + Math.floor(i / cols) * gap, items[i], color);
}

const TEXT = '#1F2328';
const MUTED = '#57606A';
const TINT = { yellow: '#FFF8E1', blue: '#E7F5FF', green: '#EBFBEE', pink: '#FFF0F6', orange: '#FFF4E6', purple: '#F3F0FF', gray: '#F1F3F5', teal: '#E6FCF5' };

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
    // --- Sales ---
    {
        key: 'sales-pipeline', name: 'Sales pipeline', description: 'Deals moving through six stages, from lead to closed won.', kind: BoardKind.WHITEBOARD, category: 'Sales', featured: true,
        seed: async (s) => {
            await label(s, 'Sales pipeline', 0, -150, { size: 44, weight: 700, color: TEXT });
            await label(s, 'One sticky per deal: company · value · next step. Move it right as it progresses.', 0, -84, { size: 18, color: MUTED });
            const stages: [string, string, string, string[]][] = [
                ['Lead', TINT.gray, 'gray', ['Acme Corp · €8k\nIntro call', 'Globex · €15k\nSend deck']],
                ['Qualified', TINT.blue, 'blue', ['Initech · €22k\nBudget confirmed', 'Umbrella · €6k\nDemo booked']],
                ['Discovery', TINT.purple, 'purple', ['Stark Ltd · €40k\nRequirements workshop']],
                ['Proposal', TINT.yellow, 'yellow', ['Wayne Ent. · €55k\nProposal sent']],
                ['Negotiation', TINT.orange, 'orange', ['Hooli · €30k\nLegal review']],
                ['Closed won', TINT.green, 'green', ['Soylent · €12k\nKick-off Monday']],
            ];
            for (let i = 0; i < stages.length; i++) {
                const [name, tint, color, deals] = stages[i];
                const sec = await section(s, name, i * 340, 0, 320, 900, tint);
                for (let d = 0; d < deals.length; d++) await addSticky(s, sec, 160, 170 + d * 270, deals[d], color);
                await label(s, 'Total: €—', 20, 850, { parent: sec, size: 16, weight: 600, color: MUTED });
            }
        },
    },
    {
        key: 'account-plan', name: 'Account plan / deal review', description: 'Stakeholders, goals, risks and next steps for a key account or deal.', kind: BoardKind.WHITEBOARD, category: 'Sales',
        seed: async (s) => {
            await label(s, 'Account plan — <Customer>', 0, -150, { size: 44, weight: 700, color: TEXT });
            await label(s, 'Deal value · close date · owner', 0, -84, { size: 18, color: MUTED });
            const cells: [string, string, string, string[]][] = [
                ['Account overview', TINT.blue, 'blue', ['Industry & size', 'Current tools']],
                ['Stakeholders', TINT.purple, 'purple', ['Champion: Head of Ops', 'Decision maker: CFO']],
                ['Goals & pains', TINT.yellow, 'yellow', ['Cut reporting time 50%', 'Manual hand-offs']],
                ['Our solution', TINT.green, 'green', ['Module A + B', 'Onboarding package']],
                ['Risks', TINT.pink, 'pink', ['Competitor incumbent', 'Budget freeze Q3']],
                ['Next steps', TINT.orange, 'orange', ['Security review — Fri', 'Pricing call — Tue']],
            ];
            for (let i = 0; i < cells.length; i++) {
                const [name, tint, color, items] = cells[i];
                const sec = await section(s, name, (i % 3) * 620, Math.floor(i / 3) * 460, 600, 440, tint);
                await stickyGrid(s, sec, items, color, { x0: 160, y0: 200, cols: 2, gap: 280 });
            }
        },
    },
    // --- Marketing ---
    {
        key: 'customer-journey', name: 'Customer journey map', description: 'Stages across, actions, touchpoints, thoughts and opportunities down.', kind: BoardKind.WHITEBOARD, category: 'Marketing', featured: true,
        seed: async (s) => {
            await label(s, 'Customer journey map', 0, -150, { size: 44, weight: 700, color: TEXT });
            await label(s, 'Persona: <name> · Scenario: <goal>', 0, -84, { size: 18, color: MUTED });
            const stages = ['Awareness', 'Consideration', 'Purchase', 'Onboarding', 'Loyalty'];
            const rows: [string, string][] = [['Actions', 'blue'], ['Touchpoints', 'purple'], ['Thoughts', 'yellow'], ['Emotions', 'pink'], ['Opportunities', 'green']];
            const left = 220;
            const colW = 300;
            const rowH = 290;
            for (let c = 0; c < stages.length; c++) await box(s, left + c * colW, 0, colW - 20, 64, '#343A40', { text: stages[c], size: 20, weight: 700, textColor: '#FFFFFF', radius: 10 });
            const examples = [
                ['Sees an ad', 'Compares plans', 'Starts trial', 'Invites team', 'Renews'],
                ['Social, search', 'Website, reviews', 'Checkout', 'Email, in-app tips', 'Account manager'],
                ['"Could this help?"', '"Is it worth it?"', '"Was that easy?"', '"Where do I start?"', '"Can\'t work without it"'],
                ['Curious', 'Unsure', 'Relieved', 'Overwhelmed', 'Confident'],
                ['Clearer value prop', 'Comparison page', 'One-step checkout', 'Guided setup', 'Referral program'],
            ];
            for (let r = 0; r < rows.length; r++) {
                const y = 90 + r * rowH;
                await box(s, 0, y, left - 20, rowH - 20, TINT.gray, { text: rows[r][0], size: 18, weight: 700, radius: 10 });
                for (let c = 0; c < stages.length; c++) await addSticky(s, s.graph.getPages()[0].id, left + c * colW + (colW - 20) / 2, y + (rowH - 20) / 2, examples[r][c], rows[r][1]);
            }
        },
    },
    {
        key: 'marketing-campaign', name: 'Marketing campaign plan', description: 'Goal, audience, message, channels, budget and a launch timeline.', kind: BoardKind.WHITEBOARD, category: 'Marketing',
        seed: async (s) => {
            await label(s, 'Campaign plan — <name>', 0, -150, { size: 44, weight: 700, color: TEXT });
            await label(s, 'Owner · launch date · budget', 0, -84, { size: 18, color: MUTED });
            const top: [string, string, string, string[]][] = [
                ['Goal & KPIs', TINT.green, 'green', ['500 sign-ups', 'CAC under €40']],
                ['Audience', TINT.blue, 'blue', ['Ops leads at 50–500 staff', 'Existing trial users']],
                ['Key message', TINT.yellow, 'yellow', ['Close the books in a day', 'Proof: customer story']],
                ['Channels', TINT.purple, 'purple', ['LinkedIn ads', 'Webinar', 'Newsletter', 'Partners']],
            ];
            for (let i = 0; i < top.length; i++) {
                const [name, tint, color, items] = top[i];
                const sec = await section(s, name, i * 600, 0, 580, items.length > 2 ? 720 : 460, tint);
                await stickyGrid(s, sec, items, color, { x0: 160, y0: 200, cols: 2, gap: 270 });
            }
            const tl = await section(s, 'Timeline', 0, 780, 2380, 360, TINT.gray);
            const steps = ['Plan\nweek 1', 'Create assets\nweeks 2–3', 'Launch\nweek 4', 'Optimise\nweeks 5–6', 'Report\nweek 7'];
            const ids: string[] = [];
            for (let i = 0; i < steps.length; i++) ids.push(await box(s, 60 + i * 460, 130, 340, 140, ['#D0EBFF', '#E5DBFF', '#FFE8CC', '#FFF3BF', '#D3F9D8'][i], { parent: tl, text: steps[i], size: 20, weight: 600, radius: 14 }));
            for (let i = 0; i < ids.length - 1; i++) await connect(s, ids[i], ids[i + 1], { type: 'STRAIGHT' });
            const budget = await section(s, 'Budget', 2400, 0, 520, 1140, TINT.orange);
            await stickyGrid(s, budget, ['Ads €6,000', 'Design €2,000', 'Webinar tools €400', 'Contingency €600'], 'orange', { x0: 260, y0: 200, cols: 1, gap: 260 });
        },
    },
    {
        key: 'content-calendar', name: 'Content calendar', description: 'Four weeks of posts, articles and emails, colour-coded by channel.', kind: BoardKind.WHITEBOARD, category: 'Marketing',
        seed: async (s) => {
            await label(s, 'Content calendar — <Month>', 0, -190, { size: 44, weight: 700, color: TEXT });
            const legend: [string, string][] = [['Blog', 'blue'], ['Social', 'pink'], ['Newsletter', 'green'], ['Video', 'orange']];
            for (let i = 0; i < legend.length; i++) {
                await box(s, i * 200, -110, 28, 28, ({ blue: '#A8DAFF', pink: '#FFBBD2', green: '#B3ECB0', orange: '#FFC488' } as Record<string, string>)[legend[i][1]], { radius: 6 });
                await label(s, legend[i][0], i * 200 + 40, -106, { size: 18, color: TEXT });
            }
            const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
            const cw = 300;
            const ch = 300;
            for (let d = 0; d < 7; d++) await box(s, 120 + d * cw, -40, cw - 12, 44, '#343A40', { text: days[d], size: 18, weight: 700, textColor: '#FFFFFF', radius: 8 });
            for (let w = 0; w < 4; w++) {
                await label(s, `Week ${w + 1}`, 0, 20 + w * ch + ch / 2 - 12, { size: 18, weight: 700, color: MUTED });
                for (let d = 0; d < 7; d++) await box(s, 120 + d * cw, 20 + w * ch, cw - 12, ch - 12, d >= 5 ? '#F8F9FA' : '#FFFFFF', { stroke: '#DEE2E6', radius: 8, name: `Week ${w + 1} ${days[d]}` });
            }
            const page = s.graph.getPages()[0].id;
            const posts: [number, number, string, string][] = [[0, 0, 'Blog: 5 reporting tips', 'blue'], [0, 2, 'LinkedIn carousel', 'pink'], [0, 4, 'Newsletter #12', 'green'], [1, 1, 'Product video', 'orange'], [1, 3, 'Customer quote', 'pink'], [2, 0, 'Blog: case study', 'blue'], [2, 4, 'Newsletter #13', 'green'], [3, 2, 'Webinar teaser', 'orange']];
            for (const [w, d, text, color] of posts) await addSticky(s, page, 120 + d * cw + (cw - 12) / 2, 20 + w * ch + (ch - 12) / 2, text, color);
        },
    },
    // --- Strategy ---
    {
        key: 'lean-canvas', name: 'Lean canvas', description: 'One-page business plan for a new product or startup idea.', kind: BoardKind.WHITEBOARD, category: 'Strategy', featured: true,
        seed: async (s) => {
            await label(s, 'Lean canvas — <Product>', 0, -120, { size: 44, weight: 700, color: TEXT });
            const W = 440;
            const H = 860;
            await section(s, '1. Problem', 0, 0, W, H, TINT.pink);
            await section(s, '4. Solution', W + 20, 0, W, H / 2 - 10, TINT.green);
            await section(s, '8. Key metrics', W + 20, H / 2 + 10, W, H / 2 - 10, TINT.blue);
            await section(s, '3. Unique value proposition', 2 * (W + 20), 0, W, H, TINT.yellow);
            await section(s, '9. Unfair advantage', 3 * (W + 20), 0, W, H / 2 - 10, TINT.purple);
            await section(s, '5. Channels', 3 * (W + 20), H / 2 + 10, W, H / 2 - 10, TINT.teal);
            await section(s, '2. Customer segments', 4 * (W + 20), 0, W, H, TINT.orange);
            const total = 5 * W + 4 * 20;
            await section(s, '7. Cost structure', 0, H + 20, total / 2 - 10, 360, TINT.gray);
            await section(s, '6. Revenue streams', total / 2 + 10, H + 20, total / 2 - 10, 360, TINT.gray);
        },
    },
    {
        key: 'business-model-canvas', name: 'Business model canvas', description: 'The nine building blocks of a business model on one board.', kind: BoardKind.WHITEBOARD, category: 'Strategy',
        seed: async (s) => {
            await label(s, 'Business model canvas', 0, -120, { size: 44, weight: 700, color: TEXT });
            const W = 440;
            const H = 860;
            await section(s, 'Key partners', 0, 0, W, H, TINT.blue);
            await section(s, 'Key activities', W + 20, 0, W, H / 2 - 10, TINT.purple);
            await section(s, 'Key resources', W + 20, H / 2 + 10, W, H / 2 - 10, TINT.purple);
            await section(s, 'Value propositions', 2 * (W + 20), 0, W, H, TINT.yellow);
            await section(s, 'Customer relationships', 3 * (W + 20), 0, W, H / 2 - 10, TINT.pink);
            await section(s, 'Channels', 3 * (W + 20), H / 2 + 10, W, H / 2 - 10, TINT.pink);
            await section(s, 'Customer segments', 4 * (W + 20), 0, W, H, TINT.orange);
            const total = 5 * W + 4 * 20;
            const cost = await section(s, 'Cost structure', 0, H + 20, total / 2 - 10, 360, TINT.gray);
            const rev = await section(s, 'Revenue streams', total / 2 + 10, H + 20, total / 2 - 10, 360, TINT.green);
            await addSticky(s, cost, 160, 200, 'Salaries, hosting', 'gray');
            await addSticky(s, rev, 160, 200, 'Subscriptions', 'green');
        },
    },
    {
        key: 'okrs', name: 'OKRs', description: 'Objectives with measurable key results and progress bars.', kind: BoardKind.WHITEBOARD, category: 'Strategy',
        seed: async (s) => {
            await label(s, 'OKRs — <Quarter>', 0, -120, { size: 44, weight: 700, color: TEXT });
            const objectives: [string, [string, number][]][] = [
                ['Delight new customers', [['Onboarding NPS from 30 to 50', 0.4], ['Time to first value under 1 day', 0.7], ['Support replies under 2 h', 0.55]]],
                ['Grow revenue', [['MRR from €80k to €120k', 0.35], ['10 new enterprise logos', 0.6], ['Churn below 2% a month', 0.8]]],
                ['Ship faster', [['Weekly releases, every week', 0.9], ['Lead time under 3 days', 0.5], ['Zero P1 incidents', 1]]],
            ];
            for (let o = 0; o < objectives.length; o++) {
                const y = o * 340;
                await box(s, 0, y, 360, 300, '#E5DBFF', { text: `Objective ${o + 1}\n${objectives[o][0]}`, size: 22, weight: 700, radius: 16 });
                for (let k = 0; k < 3; k++) {
                    const [kr, progress] = objectives[o][1][k];
                    const x = 400 + k * 420;
                    await box(s, x, y, 400, 300, '#FFFFFF', { stroke: '#DEE2E6', radius: 16, name: `KR ${o + 1}.${k + 1}` });
                    await label(s, `KR ${o + 1}.${k + 1}`, x + 24, y + 24, { size: 14, weight: 700, color: MUTED });
                    await label(s, kr, x + 24, y + 56, { size: 20, weight: 600, color: TEXT, width: 352 });
                    await box(s, x + 24, y + 230, 352, 16, '#E9ECEF', { radius: 8, name: 'Progress track' });
                    await box(s, x + 24, y + 230, Math.max(8, 352 * progress), 16, progress >= 0.7 ? '#40C057' : progress >= 0.4 ? '#FAB005' : '#FA5252', { radius: 8, name: 'Progress' });
                    await label(s, `${Math.round(progress * 100)}%`, x + 24, y + 196, { size: 16, weight: 700, color: TEXT });
                }
            }
        },
    },
    {
        key: 'competitive-analysis', name: 'Competitive analysis', description: 'Feature comparison table and a 2×2 positioning map.', kind: BoardKind.WHITEBOARD, category: 'Strategy',
        seed: async (s) => {
            await label(s, 'Competitive analysis', 0, -120, { size: 44, weight: 700, color: TEXT });
            const cols = ['Feature', 'Us', 'Competitor A', 'Competitor B', 'Competitor C'];
            const rows = [['Price / seat', '€12', '€18', '€9', '€25'], ['Real-time collaboration', '✓', '✓', '—', '✓'], ['Integrations', '40+', '100+', '10', '25'], ['Self-hosting', '✓', '—', '—', '✓'], ['Mobile app', '✓', '✓', '✓', '—'], ['Support', '24/7 chat', 'Email', 'Forum', '24/7 phone']];
            const cw = [300, 200, 200, 200, 200];
            const xs = cw.map((_, i) => cw.slice(0, i).reduce((a, b) => a + b, 0));
            for (let c = 0; c < cols.length; c++) await box(s, xs[c], 0, cw[c] - 4, 56, c === 1 ? '#1971C2' : '#343A40', { text: cols[c], size: 17, weight: 700, textColor: '#FFFFFF', radius: 6 });
            for (let r = 0; r < rows.length; r++) {
                for (let c = 0; c < cols.length; c++) {
                    await box(s, xs[c], 60 + r * 60, cw[c] - 4, 56, c === 1 ? '#E7F5FF' : r % 2 ? '#F8F9FA' : '#FFFFFF', { stroke: '#E9ECEF', text: rows[r][c], size: 16, weight: c === 0 ? 600 : 400, radius: 6 });
                }
            }
            // Positioning map.
            const mx = 1240;
            const map = await section(s, 'Positioning map', mx, 0, 760, 760, '#FFFFFF');
            await box(s, 379, 60, 2, 640, '#ADB5BD', { parent: map, radius: 0, name: 'Y axis' });
            await box(s, 60, 379, 640, 2, '#ADB5BD', { parent: map, radius: 0, name: 'X axis' });
            await label(s, 'Simple', 60, 390, { parent: map, size: 14, color: MUTED });
            await label(s, 'Powerful', 640, 390, { parent: map, size: 14, color: MUTED });
            await label(s, 'Premium', 392, 64, { parent: map, size: 14, color: MUTED });
            await label(s, 'Budget', 392, 676, { parent: map, size: 14, color: MUTED });
            const dots: [string, number, number, string][] = [['Us', 520, 250, '#1971C2'], ['A', 600, 150, '#868E96'], ['B', 180, 560, '#868E96'], ['C', 200, 160, '#868E96']];
            for (const [name, x, y, fill] of dots) {
                await box(s, x - 22, y - 22, 44, 44, fill, { parent: map, type: 'ELLIPSE', name });
                await label(s, name === 'Us' ? 'Us' : `Competitor ${name}`, x + 30, y - 10, { parent: map, size: 16, weight: 600, color: TEXT });
            }
        },
    },
    // --- Ideation / Meetings ---
    {
        key: 'mind-map', name: 'Mind map', description: 'A central topic with branches and ideas around it.', kind: BoardKind.WHITEBOARD, category: 'Ideation', featured: true,
        seed: async (s) => {
            const center = await box(s, -160, -60, 320, 120, '#343A40', { text: 'Central topic', size: 26, weight: 700, textColor: '#FFFFFF', radius: 60 });
            const branches: [string, string, string[]][] = [
                ['Goals', '#D0EBFF', ['Grow usage', 'Reduce churn']],
                ['Users', '#E5DBFF', ['Admins', 'Contributors']],
                ['Ideas', '#FFF3BF', ['Templates', 'AI assist']],
                ['Risks', '#FFE3E3', ['Scope creep', 'Timeline']],
                ['Resources', '#D3F9D8', ['Design team', 'Budget']],
                ['Next steps', '#FFE8CC', ['User interviews', 'Prototype']],
            ];
            for (let i = 0; i < branches.length; i++) {
                const a = (i / branches.length) * Math.PI * 2 - Math.PI / 2;
                const bx = Math.cos(a) * 520;
                const by = Math.sin(a) * 360;
                const b = await box(s, bx - 110, by - 40, 220, 80, branches[i][1], { text: branches[i][0], size: 22, weight: 700, radius: 40 });
                await connect(s, center, b, { type: 'CURVED', end: 'NONE', color: '#868E96' });
                for (let j = 0; j < branches[i][2].length; j++) {
                    const la = a + (j === 0 ? -0.28 : 0.28);
                    const lx = Math.cos(la) * 900;
                    const ly = Math.sin(la) * 620;
                    const leaf = await box(s, lx - 95, ly - 28, 190, 56, '#FFFFFF', { stroke: '#CED4DA', text: branches[i][2][j], size: 17, radius: 28 });
                    await connect(s, b, leaf, { type: 'CURVED', end: 'NONE', color: '#ADB5BD' });
                }
            }
        },
    },
    {
        key: 'workshop-agenda', name: 'Workshop agenda', description: 'Timed agenda, goals, materials and a parking lot for a workshop.', kind: BoardKind.WHITEBOARD, category: 'Meetings',
        seed: async (s) => {
            await label(s, 'Workshop — <Topic>', 0, -150, { size: 44, weight: 700, color: TEXT });
            await label(s, 'Date · location / link · facilitator', 0, -84, { size: 18, color: MUTED });
            const agenda = await section(s, 'Agenda', 0, 0, 1000, 900, '#FFFFFF');
            const items: [string, string, string, string][] = [
                ['09:00', 'Welcome & goals', 'Facilitator', '#D0EBFF'], ['09:15', 'Icebreaker', 'Everyone', '#FFF3BF'], ['09:30', 'Problem framing', 'Product lead', '#E5DBFF'],
                ['10:15', 'Break', '—', '#F1F3F5'], ['10:30', 'Ideation (silent, then share)', 'Everyone', '#FFE8CC'], ['11:15', 'Dot voting', 'Everyone', '#FFDEEB'],
                ['11:40', 'Next steps & owners', 'Facilitator', '#D3F9D8'], ['12:00', 'Close', '—', '#F1F3F5'],
            ];
            for (let i = 0; i < items.length; i++) {
                const y = 120 + i * 92;
                await box(s, 40, y, 140, 76, '#343A40', { parent: agenda, text: items[i][0], size: 20, weight: 700, textColor: '#FFFFFF', radius: 10 });
                await box(s, 196, y, 520, 76, items[i][3], { parent: agenda, text: items[i][1], size: 20, weight: 600, radius: 10, align: 'LEFT' });
                await box(s, 732, y, 228, 76, '#F8F9FA', { parent: agenda, text: items[i][2], size: 16, radius: 10, stroke: '#E9ECEF' });
            }
            const goals = await section(s, 'Goals', 1040, 0, 600, 430, TINT.green);
            await stickyGrid(s, goals, ['Agree on the problem', 'Pick 3 ideas to test'], 'green', { x0: 160, y0: 200, cols: 2, gap: 280 });
            const parking = await section(s, 'Parking lot', 1040, 470, 600, 430, TINT.yellow);
            await addSticky(s, parking, 160, 200, 'Questions for later', 'yellow');
        },
    },
    // --- Diagrams ---
    {
        key: 'org-chart', name: 'Org chart', description: 'Reporting lines from leadership to teams.', kind: BoardKind.DIAGRAM, category: 'Planning',
        seed: async (s) => {
            await s.run('import_mermaid', {
                mermaid: 'flowchart TD\n  CEO[CEO · Alex Morgan] --> CTO[CTO · Sam Lee]\n  CEO --> CFO[CFO · Priya Shah]\n  CEO --> COO[COO · Jordan Kim]\n  CTO --> ENG[Engineering · 12 people]\n  CTO --> DES[Design · 4 people]\n  CFO --> FIN[Finance · 3 people]\n  COO --> OPS[Operations · 6 people]\n  COO --> SUP[Support · 8 people]',
                x: 0, y: 0,
            });
        },
    },
    {
        key: 'sequence-diagram', name: 'Sequence diagram', description: 'Messages between a user, the app, the API and the database over time.', kind: BoardKind.DIAGRAM, category: 'Engineering',
        seed: async (s) => {
            await label(s, 'Sign-in sequence', 0, -110, { size: 36, weight: 700, color: TEXT });
            const actors = ['User', 'Web app', 'API', 'Database'];
            const gap = 320;
            const fills = ['#E7F5FF', '#F3F0FF', '#FFF4E6', '#EBFBEE'];
            const top = 0;
            const bottom = 760;
            const cx = actors.map((_, i) => i * gap + 100);
            for (let i = 0; i < actors.length; i++) {
                await box(s, cx[i] - 100, top, 200, 64, fills[i], { stroke: '#ADB5BD', text: actors[i], size: 20, weight: 700, radius: 10 });
                const line = await s.run('create_vector', { x: cx[i], y: top + 64, name: `${actors[i]} lifeline`, path: `M 0 0 L 0 ${bottom - top - 128}`, stroke: '#ADB5BD', stroke_weight: 2 });
                dash(s, line.id, [8, 8]);
                await box(s, cx[i] - 100, bottom - 64, 200, 64, fills[i], { stroke: '#ADB5BD', text: actors[i], size: 20, weight: 700, radius: 10 });
            }
            const msgs: [number, number, string, boolean][] = [[0, 1, 'Enter email + password', false], [1, 2, 'POST /auth/sign-in', false], [2, 3, 'Find user by email', false], [3, 2, 'User row', true], [2, 1, '200 + session cookie', true], [1, 0, 'Show dashboard', true]];
            let y = 140;
            for (const [from, to, text, back] of msgs) {
                if (from === to) continue;
                await arrow(s, cx[from], y, cx[to], y, { label: text, dashed: back });
                y += 90;
            }
            await box(s, cx[2] + 20, 428, 260, 52, '#FFF9DB', { stroke: '#FCC419', text: 'Verify password hash', size: 15, radius: 6 });
        },
    },
    {
        key: 'erd', name: 'Entity relationship diagram', description: 'Tables with columns and their relationships.', kind: BoardKind.DIAGRAM, category: 'Engineering',
        seed: async (s) => {
            await label(s, 'Data model', 0, -110, { size: 36, weight: 700, color: TEXT });
            const tables: [string, number, number, string[]][] = [
                ['customers', 0, 0, ['id  uuid  PK', 'name  text', 'email  text  unique', 'created_at  timestamptz']],
                ['orders', 520, 0, ['id  uuid  PK', 'customer_id  uuid  FK', 'status  order_status', 'total  numeric(12,2)', 'placed_at  timestamptz']],
                ['order_items', 1040, 0, ['id  uuid  PK', 'order_id  uuid  FK', 'product_id  uuid  FK', 'quantity  int', 'unit_price  numeric']],
                ['products', 1040, 440, ['id  uuid  PK', 'sku  text  unique', 'name  text', 'price  numeric(12,2)']],
            ];
            const ids: Record<string, string> = {};
            for (const [name, x, y, cols] of tables) {
                const f = await s.run('create_shape', { type: 'FRAME', x, y, width: 380, height: 56 + cols.length * 44, name });
                await s.run('set_fill', { id: f.id, color: '#FFFFFF' });
                await s.run('set_stroke', { id: f.id, color: '#ADB5BD', weight: 1 });
                await s.run('set_radius', { id: f.id, radius: 10 }).catch(() => undefined);
                await box(s, 0, 0, 380, 56, '#364FC7', { parent: f.id, radius: 0, name: `${name} header` });
                await label(s, name, 20, 16, { parent: f.id, size: 20, weight: 700, color: '#FFFFFF' });
                for (let i = 0; i < cols.length; i++) {
                    if (i % 2) await box(s, 0, 56 + i * 44, 380, 44, '#F8F9FA', { parent: f.id, radius: 0, name: 'Row' });
                    await label(s, cols[i].replace(/ {2}/g, '   '), 20, 68 + i * 44, { parent: f.id, size: 16, weight: cols[i].includes('PK') ? 700 : 400, color: TEXT });
                }
                ids[name] = f.id;
            }
            await connect(s, ids.customers, ids.orders, { label: '1 — *', type: 'STRAIGHT' });
            await connect(s, ids.orders, ids.order_items, { label: '1 — *', type: 'STRAIGHT' });
            await connect(s, ids.products, ids.order_items, { label: '1 — *', type: 'STRAIGHT' });
        },
    },
    // --- Design ---
    {
        key: 'landing-page', name: 'Landing page wireframe', description: 'Navigation, hero, logos, features, testimonial, pricing and footer.', kind: BoardKind.DESIGN, category: 'Wireframes', featured: true,
        seed: async (s) => {
            const f = await frame(s, 'Landing page — Desktop', 0, 0, 1440, 2760);
            const G = { line: '#DEE2E6', block: '#E9ECEF', soft: '#F8F9FA', dark: '#343A40', accent: '#228BE6' };
            await box(s, 0, 0, 1440, 80, '#FFFFFF', { parent: f, radius: 0, stroke: G.line, name: 'Nav' });
            await label(s, 'Brand', 120, 26, { parent: f, size: 24, weight: 700, color: TEXT });
            for (let i = 0; i < 4; i++) await label(s, ['Product', 'Pricing', 'Customers', 'Docs'][i], 720 + i * 120, 30, { parent: f, size: 16, color: MUTED });
            await box(s, 1180, 18, 140, 44, G.accent, { parent: f, text: 'Get started', size: 16, weight: 600, textColor: '#FFFFFF', radius: 8 });
            await label(s, 'A headline that says what you do', 120, 200, { parent: f, size: 56, weight: 700, color: TEXT, width: 620 });
            await label(s, 'One or two sentences that explain the value for the visitor and why it matters now.', 120, 380, { parent: f, size: 20, color: MUTED, width: 560 });
            await box(s, 120, 480, 200, 56, G.accent, { parent: f, text: 'Start free trial', size: 18, weight: 600, textColor: '#FFFFFF', radius: 10 });
            await box(s, 340, 480, 180, 56, '#FFFFFF', { parent: f, stroke: G.line, text: 'Book a demo', size: 18, weight: 600, radius: 10 });
            await box(s, 800, 160, 520, 420, G.block, { parent: f, text: 'Product screenshot', size: 18, textColor: MUTED, radius: 16 });
            await label(s, 'Trusted by teams at', 120, 660, { parent: f, size: 16, weight: 600, color: MUTED });
            for (let i = 0; i < 6; i++) await box(s, 120 + i * 205, 700, 175, 56, G.soft, { parent: f, text: 'Logo', size: 14, textColor: MUTED, radius: 8 });
            await label(s, 'Features', 120, 860, { parent: f, size: 36, weight: 700, color: TEXT });
            for (let i = 0; i < 3; i++) {
                const x = 120 + i * 410;
                await box(s, x, 940, 380, 300, '#FFFFFF', { parent: f, stroke: G.line, radius: 16, name: `Feature ${i + 1}` });
                await box(s, x + 32, 972, 56, 56, '#D0EBFF', { parent: f, radius: 12, name: 'Icon' });
                await label(s, `Feature ${i + 1}`, x + 32, 1052, { parent: f, size: 22, weight: 700, color: TEXT });
                await label(s, 'Short description of the benefit in a sentence or two.', x + 32, 1092, { parent: f, size: 16, color: MUTED, width: 316 });
            }
            await box(s, 120, 1320, 1200, 280, G.soft, { parent: f, radius: 16, name: 'Testimonial' });
            await label(s, '"This cut our reporting time in half. The team loves it."', 200, 1390, { parent: f, size: 28, weight: 600, color: TEXT, width: 1040, align: 'CENTER' });
            await label(s, 'Name Surname · Role, Company', 200, 1490, { parent: f, size: 16, color: MUTED, width: 1040, align: 'CENTER' });
            await label(s, 'Pricing', 120, 1680, { parent: f, size: 36, weight: 700, color: TEXT });
            const plans: [string, string][] = [['Starter', '€0'], ['Team', '€12'], ['Business', '€29']];
            for (let i = 0; i < 3; i++) {
                const x = 120 + i * 410;
                await box(s, x, 1760, 380, 560, i === 1 ? '#E7F5FF' : '#FFFFFF', { parent: f, stroke: i === 1 ? G.accent : G.line, radius: 16, name: `Plan ${plans[i][0]}` });
                await label(s, plans[i][0], x + 32, 1800, { parent: f, size: 22, weight: 700, color: TEXT });
                await label(s, `${plans[i][1]} / user / month`, x + 32, 1844, { parent: f, size: 18, color: MUTED });
                for (let k = 0; k < 4; k++) await label(s, `✓ Plan feature ${k + 1}`, x + 32, 1920 + k * 40, { parent: f, size: 16, color: TEXT });
                await box(s, x + 32, 2220, 316, 52, i === 1 ? G.accent : '#FFFFFF', { parent: f, stroke: i === 1 ? undefined : G.line, text: 'Choose plan', size: 16, weight: 600, textColor: i === 1 ? '#FFFFFF' : TEXT, radius: 10 });
            }
            await box(s, 0, 2420, 1440, 340, G.dark, { parent: f, radius: 0, name: 'Footer' });
            await label(s, 'Brand', 120, 2500, { parent: f, size: 24, weight: 700, color: '#FFFFFF' });
            for (let c = 0; c < 3; c++) for (let r = 0; r < 4; r++) await label(s, `Link ${r + 1}`, 720 + c * 200, 2500 + r * 36, { parent: f, size: 16, color: '#CED4DA' });
        },
    },
    {
        key: 'dashboard-wireframe', name: 'Dashboard wireframe', description: 'Sidebar, KPI cards, charts and a table for an admin dashboard.', kind: BoardKind.DESIGN, category: 'Wireframes',
        seed: async (s) => {
            const f = await frame(s, 'Dashboard — Desktop', 0, 0, 1440, 1024);
            await s.run('set_fill', { id: f, color: '#F8F9FA' });
            await box(s, 0, 0, 240, 1024, '#212529', { parent: f, radius: 0, name: 'Sidebar' });
            await label(s, 'Brand', 32, 28, { parent: f, size: 22, weight: 700, color: '#FFFFFF' });
            const nav = ['Overview', 'Customers', 'Orders', 'Products', 'Reports', 'Settings'];
            for (let i = 0; i < nav.length; i++) {
                if (i === 0) await box(s, 16, 92, 208, 44, '#343A40', { parent: f, radius: 8, name: 'Active item' });
                await label(s, nav[i], 40, 104 + i * 52, { parent: f, size: 16, weight: i === 0 ? 600 : 400, color: i === 0 ? '#FFFFFF' : '#ADB5BD' });
            }
            await box(s, 240, 0, 1200, 72, '#FFFFFF', { parent: f, radius: 0, stroke: '#E9ECEF', name: 'Top bar' });
            await label(s, 'Overview', 272, 22, { parent: f, size: 24, weight: 700, color: TEXT });
            await box(s, 1000, 16, 320, 40, '#F1F3F5', { parent: f, radius: 8, text: 'Search…', size: 14, textColor: MUTED, align: 'LEFT' });
            await box(s, 1344, 16, 40, 40, '#CED4DA', { parent: f, type: 'ELLIPSE', name: 'Avatar' });
            const kpis: [string, string, string][] = [['Revenue', '€84,200', '+12%'], ['Orders', '1,284', '+4%'], ['Customers', '3,910', '+8%'], ['Churn', '1.8%', '−0.3%']];
            for (let i = 0; i < 4; i++) {
                const x = 272 + i * 290;
                await box(s, x, 104, 270, 128, '#FFFFFF', { parent: f, stroke: '#E9ECEF', radius: 12, name: `KPI ${kpis[i][0]}` });
                await label(s, kpis[i][0], x + 24, 124, { parent: f, size: 14, color: MUTED });
                await label(s, kpis[i][1], x + 24, 152, { parent: f, size: 30, weight: 700, color: TEXT });
                await label(s, kpis[i][2], x + 24, 198, { parent: f, size: 14, weight: 600, color: '#2F9E44' });
            }
            await box(s, 272, 256, 740, 360, '#FFFFFF', { parent: f, stroke: '#E9ECEF', radius: 12, name: 'Line chart card' });
            await label(s, 'Revenue over time', 296, 276, { parent: f, size: 18, weight: 700, color: TEXT });
            const pts = [0, 40, 25, 70, 60, 95, 80, 130, 120, 150, 170, 190];
            const path = pts.map((v, i) => `${i ? 'L' : 'M'} ${i * 60} ${220 - v}`).join(' ');
            await s.run('create_vector', { x: 312, y: 340, name: 'Line chart', path, stroke: '#228BE6', stroke_weight: 3, parent_id: f });
            await box(s, 1036, 256, 372, 360, '#FFFFFF', { parent: f, stroke: '#E9ECEF', radius: 12, name: 'Bar chart card' });
            await label(s, 'Orders by channel', 1060, 276, { parent: f, size: 18, weight: 700, color: TEXT });
            const bars = [180, 120, 220, 90, 150];
            for (let i = 0; i < bars.length; i++) await box(s, 1072 + i * 64, 580 - bars[i], 40, bars[i], i === 2 ? '#228BE6' : '#A5D8FF', { parent: f, radius: 6, name: 'Bar' });
            await box(s, 272, 640, 1136, 352, '#FFFFFF', { parent: f, stroke: '#E9ECEF', radius: 12, name: 'Table card' });
            await label(s, 'Recent orders', 296, 660, { parent: f, size: 18, weight: 700, color: TEXT });
            const heads = ['Order', 'Customer', 'Date', 'Status', 'Total'];
            for (let c = 0; c < heads.length; c++) await label(s, heads[c], 296 + c * 220, 708, { parent: f, size: 13, weight: 700, color: MUTED });
            for (let r = 0; r < 5; r++) {
                await box(s, 288, 740 + r * 48, 1104, 1, '#E9ECEF', { parent: f, radius: 0, name: 'Divider' });
                const cells = [`#10${42 + r}`, ['Acme', 'Globex', 'Initech', 'Hooli', 'Stark'][r], `Dec ${20 + r}`, r % 2 ? 'Shipped' : 'Paid', `€${(r + 1) * 120}`];
                for (let c = 0; c < cells.length; c++) await label(s, cells[c], 296 + c * 220, 754 + r * 48, { parent: f, size: 15, color: TEXT });
            }
        },
    },
    {
        key: 'design-system', name: 'Design system starter', description: 'Colour variables, type styles and basic components as frames.', kind: BoardKind.DESIGN, category: 'Design', featured: true,
        seed: async (s) => {
            const colors = await frame(s, 'Colors', 0, 0, 1200, 760);
            await label(s, 'Colors', 48, 40, { parent: colors, size: 36, weight: 700, color: TEXT });
            const collection = await s.run('create_collection', { name: 'Colors' }).catch(() => null);
            const groups: [string, [string, string][]][] = [
                ['Primary', [['primary-50', '#E7F5FF'], ['primary-200', '#A5D8FF'], ['primary-500', '#339AF0'], ['primary-700', '#1C7ED6'], ['primary-900', '#1864AB']]],
                ['Neutral', [['neutral-0', '#FFFFFF'], ['neutral-100', '#F1F3F5'], ['neutral-300', '#DEE2E6'], ['neutral-600', '#868E96'], ['neutral-900', '#212529']]],
                ['Semantic', [['success', '#2F9E44'], ['warning', '#F59F00'], ['danger', '#E03131'], ['info', '#1971C2']]],
            ];
            for (let g = 0; g < groups.length; g++) {
                const y = 120 + g * 210;
                await label(s, groups[g][0], 48, y, { parent: colors, size: 18, weight: 700, color: MUTED });
                for (let i = 0; i < groups[g][1].length; i++) {
                    const [name, hex] = groups[g][1][i];
                    const x = 48 + i * 220;
                    const sw = await box(s, x, y + 36, 200, 96, hex, { parent: colors, stroke: '#DEE2E6', radius: 12, name });
                    await label(s, `${name}\n${hex}`, x, y + 142, { parent: colors, size: 13, color: TEXT });
                    if (collection?.id) {
                        const v = await s.run('create_variable', { name: `${groups[g][0].toLowerCase()}/${name}`, type: 'COLOR', collection_id: collection.id, value: hex }).catch(() => null);
                        if (v?.id) await s.run('bind_variable', { node_id: sw, field: 'fills/0/color', variable_id: v.id }).catch(() => undefined);
                    }
                }
            }
            // Variables reach the room on the editor's next history change (OpenPencil collab), and tools record none.
            s.editor.updateNodeWithUndo?.(colors, { name: 'Colors' });
            const type = await frame(s, 'Typography', 1280, 0, 1000, 760);
            await label(s, 'Typography', 48, 40, { parent: type, size: 36, weight: 700, color: TEXT });
            const styles: [string, number, number][] = [['Display', 56, 700], ['Heading 1', 40, 700], ['Heading 2', 32, 600], ['Heading 3', 24, 600], ['Body large', 18, 400], ['Body', 16, 400], ['Caption', 13, 400]];
            let ty = 130;
            for (const [name, size, weight] of styles) {
                await label(s, `${name} · ${size}/${Math.round(size * 1.3)} · ${weight}`, 48, ty, { parent: type, size: 12, color: MUTED });
                await label(s, 'The quick brown fox', 48, ty + 18, { parent: type, size, weight, color: TEXT, name });
                ty += size * 1.3 + 40;
            }
            const comps = await frame(s, 'Components', 0, 840, 2280, 420);
            await label(s, 'Components', 48, 40, { parent: comps, size: 36, weight: 700, color: TEXT });
            await box(s, 48, 130, 160, 48, '#1C7ED6', { parent: comps, text: 'Primary', size: 16, weight: 600, textColor: '#FFFFFF', radius: 8, name: 'Button / Primary' });
            await box(s, 228, 130, 160, 48, '#FFFFFF', { parent: comps, stroke: '#CED4DA', text: 'Secondary', size: 16, weight: 600, radius: 8, name: 'Button / Secondary' });
            await box(s, 408, 130, 160, 48, '#E03131', { parent: comps, text: 'Danger', size: 16, weight: 600, textColor: '#FFFFFF', radius: 8, name: 'Button / Danger' });
            await label(s, 'Email', 48, 220, { parent: comps, size: 14, weight: 600, color: TEXT });
            await box(s, 48, 246, 360, 48, '#FFFFFF', { parent: comps, stroke: '#CED4DA', text: 'name@company.com', size: 15, textColor: MUTED, radius: 8, align: 'LEFT', name: 'Input' });
            const badges: [string, string, string][] = [['New', '#D0EBFF', '#1864AB'], ['Active', '#D3F9D8', '#2B8A3E'], ['Pending', '#FFF3BF', '#E67700'], ['Failed', '#FFE3E3', '#C92A2A']];
            for (let i = 0; i < badges.length; i++) await box(s, 640 + i * 120, 136, 100, 32, badges[i][1], { parent: comps, text: badges[i][0], size: 13, weight: 600, textColor: badges[i][2], radius: 16, name: `Badge / ${badges[i][0]}` });
            await box(s, 1160, 120, 360, 220, '#FFFFFF', { parent: comps, stroke: '#DEE2E6', radius: 16, name: 'Card' });
            await label(s, 'Card title', 1184, 144, { parent: comps, size: 20, weight: 700, color: TEXT });
            await label(s, 'Supporting text for the card goes here.', 1184, 180, { parent: comps, size: 15, color: MUTED, width: 312 });
        },
    },
    {
        key: 'slide-deck', name: 'Slide deck', description: 'Five 1920×1080 slides: title, agenda, content, big number and closing.', kind: BoardKind.DESIGN, category: 'Design',
        seed: async (s) => {
            const W = 1920;
            const H = 1080;
            const at = (i: number) => ({ x: (i % 3) * (W + 200), y: Math.floor(i / 3) * (H + 200) });
            let p = at(0);
            const s1 = await frame(s, '1 — Title', p.x, p.y, W, H);
            await s.run('set_fill', { id: s1, color: '#1864AB' });
            await label(s, 'Presentation title', 160, 400, { parent: s1, size: 112, weight: 700, color: '#FFFFFF' });
            await label(s, 'Subtitle · Presenter · Date', 160, 580, { parent: s1, size: 40, color: '#D0EBFF' });
            p = at(1);
            const s2 = await frame(s, '2 — Agenda', p.x, p.y, W, H);
            await label(s, 'Agenda', 160, 140, { parent: s2, size: 80, weight: 700, color: TEXT });
            const agenda = ['Where we are', 'What we learned', 'What we propose', 'Next steps'];
            for (let i = 0; i < agenda.length; i++) {
                await box(s, 160, 340 + i * 150, 96, 96, '#E7F5FF', { parent: s2, type: 'ELLIPSE', name: `Number ${i + 1}` });
                await label(s, String(i + 1), 160, 362 + i * 150, { parent: s2, size: 44, weight: 700, color: '#1864AB', width: 96, align: 'CENTER' });
                await label(s, agenda[i], 300, 362 + i * 150, { parent: s2, size: 48, color: TEXT });
            }
            p = at(2);
            const s3 = await frame(s, '3 — Content', p.x, p.y, W, H);
            await label(s, 'Two-column slide', 160, 140, { parent: s3, size: 72, weight: 700, color: TEXT });
            await label(s, '• A key point in one line\n• Another supporting point\n• Evidence or a quote\n• What it means for us', 160, 320, { parent: s3, size: 40, color: TEXT, width: 760 });
            await box(s, 1000, 300, 760, 620, '#F1F3F5', { parent: s3, text: 'Image or chart', size: 32, textColor: MUTED, radius: 24 });
            p = at(3);
            const s4 = await frame(s, '4 — Big number', p.x, p.y, W, H);
            await s.run('set_fill', { id: s4, color: '#F8F9FA' });
            await label(s, '42%', 160, 300, { parent: s4, size: 280, weight: 700, color: '#1C7ED6' });
            await label(s, 'of customers finish onboarding in their first week', 160, 680, { parent: s4, size: 48, color: TEXT, width: 1400 });
            p = at(4);
            const s5 = await frame(s, '5 — Thank you', p.x, p.y, W, H);
            await s.run('set_fill', { id: s5, color: '#212529' });
            await label(s, 'Thank you', 160, 420, { parent: s5, size: 120, weight: 700, color: '#FFFFFF' });
            await label(s, 'Questions? name@company.com', 160, 600, { parent: s5, size: 40, color: '#ADB5BD' });
        },
    },
    {
        key: 'user-persona', name: 'User persona', description: 'Who the user is, their goals, frustrations and a quote.', kind: BoardKind.WHITEBOARD, category: 'Product',
        seed: async (s) => {
            await label(s, 'User persona', 0, -120, { size: 44, weight: 700, color: TEXT });
            const card = await section(s, 'Profile', 0, 0, 560, 880, '#FFFFFF');
            await box(s, 180, 90, 200, 200, '#D0EBFF', { parent: card, type: 'ELLIPSE', name: 'Photo' });
            await label(s, 'Maria, 34', 40, 320, { parent: card, size: 32, weight: 700, color: TEXT, width: 480, align: 'CENTER' });
            await label(s, 'Operations manager · mid-size retailer', 40, 370, { parent: card, size: 18, color: MUTED, width: 480, align: 'CENTER' });
            const facts = ['Location: Lisbon', 'Team: 8 people', 'Tools: spreadsheets, email', 'Tech comfort: medium'];
            for (let i = 0; i < facts.length; i++) await box(s, 40, 450 + i * 64, 480, 52, '#F8F9FA', { parent: card, text: facts[i], size: 17, radius: 10, align: 'LEFT' });
            await box(s, 40, 730, 480, 110, '#FFF9DB', { parent: card, text: '"I just want one place where I can see what is late."', size: 18, weight: 600, radius: 12 });
            const blocks: [string, string, string, string[]][] = [
                ['Goals', TINT.green, 'green', ['Fewer status meetings', 'Spot delays early']],
                ['Frustrations', TINT.pink, 'pink', ['Data in 5 tools', 'Manual weekly report']],
                ['Behaviours', TINT.blue, 'blue', ['Checks phone between stores', 'Prefers short videos']],
                ['Needs from us', TINT.purple, 'purple', ['Mobile overview', 'Automatic alerts']],
            ];
            for (let i = 0; i < blocks.length; i++) {
                const [name, tint, color, items] = blocks[i];
                const sec = await section(s, name, 600 + (i % 2) * 620, Math.floor(i / 2) * 450, 600, 430, tint);
                await stickyGrid(s, sec, items, color, { x0: 160, y0: 200, cols: 2, gap: 280 });
            }
        },
    },
];

export const templateByKey = (key: string) => BUILTIN_TEMPLATES.find((t) => t.key === key);
