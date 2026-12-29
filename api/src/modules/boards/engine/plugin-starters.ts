import type { BoardPluginPlacement } from 'generated/prisma';
import type { PluginInputSpec } from '../dto/board-extensions.dto';

/**
 * 21 §28 — built-in starter plugins an organization admin can install (GET /boards/plugins/starters). They are plain
 * Figma Plugin API scripts with typed inputs, run by the same isolated script worker as organization plugins: globals
 * `figma`, `inputs`, `selection` (node ids) and `console`.
 */
export interface PluginStarter {
    key: string;
    name: string;
    description: string;
    icon: string;
    placement: BoardPluginPlacement;
    inputs: PluginInputSpec[];
    code: string;
}

const STICKY_GRID = `// Grid of stickies from lines: one sticky note per line of text, in a section.
const COLORS = {
  Yellow: { r: 1, g: 0.851, b: 0.4 }, Blue: { r: 0.659, g: 0.855, b: 1 }, Green: { r: 0.702, g: 0.925, b: 0.69 },
  Pink: { r: 1, g: 0.733, b: 0.824 }, Orange: { r: 1, g: 0.769, b: 0.533 }, Purple: { r: 0.835, g: 0.757, b: 1 },
};
const lines = String(inputs.lines || '').split(/\\r?\\n/).map((l) => l.trim()).filter(Boolean).slice(0, 200);
if (!lines.length) throw new Error('Add at least one line of text');
const columns = Math.max(1, Math.min(12, Math.round(Number(inputs.columns) || 4)));
const size = 200, gap = 24, pad = 48;
await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
const rows = Math.ceil(lines.length / columns);
const section = figma.createSection();
section.name = inputs.title || 'Stickies';
section.resizeWithoutConstraints(pad * 2 + columns * size + (columns - 1) * gap, pad * 2 + rows * size + (rows - 1) * gap);
const origin = figma.viewport.center;
section.x = Math.round(origin.x - section.width / 2);
section.y = Math.round(origin.y - section.height / 2);
lines.forEach((text, i) => {
  const note = figma.createFrame();
  note.name = text.slice(0, 40);
  note.resize(size, size);
  note.cornerRadius = 4;
  note.fills = [{ type: 'SOLID', color: COLORS[inputs.color] || COLORS.Yellow }];
  note.effects = [{ type: 'DROP_SHADOW', color: { r: 0, g: 0, b: 0, a: 0.12 }, offset: { x: 0, y: 2 }, radius: 6, spread: 0, visible: true, blendMode: 'NORMAL' }];
  section.appendChild(note);
  note.x = pad + (i % columns) * (size + gap);
  note.y = pad + Math.floor(i / columns) * (size + gap);
  const label = figma.createText();
  note.appendChild(label);
  label.fontName = { family: 'Inter', style: 'Regular' };
  label.characters = text;
  label.fontSize = 18;
  label.resize(size - 32, size - 32);
  label.textAutoResize = 'NONE';
  label.x = 16;
  label.y = 16;
});
({ created: lines.length, section: section.id })
`;

const RENAME_LAYERS = `// Rename layers by pattern. Tokens: {name} (current name), {n} (1, 2, 3…), {nn} (01, 02…), {type} (FRAME, TEXT…).
const pattern = String(inputs.pattern || '{name} {n}');
const start = Math.round(Number(inputs.start) || 1);
let targets = selection.map((id) => figma.getNodeById(id)).filter(Boolean);
if (!targets.length) targets = figma.currentPage.children.slice();
if (inputs.find) {
  let re;
  try { re = new RegExp(String(inputs.find)); } catch (e) { throw new Error('"Only names matching" is not a valid pattern'); }
  targets = targets.filter((node) => re.test(node.name));
}
const width = String(start + targets.length - 1).length;
targets.forEach((node, i) => {
  const n = start + i;
  node.name = pattern
    .replaceAll('{name}', node.name)
    .replaceAll('{nn}', String(n).padStart(Math.max(2, width), '0'))
    .replaceAll('{n}', String(n))
    .replaceAll('{type}', node.type)
    .slice(0, 500);
});
console.log('Renamed ' + targets.length + ' layer(s)');
({ renamed: targets.length })
`;

const PALETTE = `// Color palette from variables: a swatch (with name and hex) for every local color variable.
const vars = await figma.variables.getLocalVariablesAsync('COLOR');
if (!vars.length) throw new Error('This board has no color variables yet');
const columns = Math.max(1, Math.min(16, Math.round(Number(inputs.columns) || 6)));
const swatch = Math.max(24, Math.min(400, Math.round(Number(inputs.size) || 96)));
await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
await figma.loadFontAsync({ family: 'Inter', style: 'Medium' });
const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
const resolve = async (variable, depth = 0) => {
  const collection = await figma.variables.getVariableCollectionByIdAsync(variable.variableCollectionId);
  const value = variable.valuesByMode[collection ? collection.defaultModeId : Object.keys(variable.valuesByMode)[0]];
  if (value && value.type === 'VARIABLE_ALIAS' && depth < 5) {
    const target = await figma.variables.getVariableByIdAsync(value.id);
    return target ? resolve(target, depth + 1) : null;
  }
  return value && typeof value.r === 'number' ? value : null;
};
const board = figma.createFrame();
board.name = inputs.title || 'Color palette';
board.layoutMode = 'HORIZONTAL';
board.layoutWrap = 'WRAP';
board.itemSpacing = 16;
board.counterAxisSpacing = 24;
board.paddingTop = board.paddingBottom = board.paddingLeft = board.paddingRight = 32;
board.resize(64 + columns * swatch + (columns - 1) * 16, 100);
board.primaryAxisSizingMode = 'FIXED';
board.counterAxisSizingMode = 'AUTO';
board.fills = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }];
let made = 0;
for (const variable of vars) {
  const color = await resolve(variable);
  if (!color) continue;
  const item = figma.createFrame();
  item.name = variable.name;
  item.layoutMode = 'VERTICAL';
  item.itemSpacing = 6;
  item.fills = [];
  item.primaryAxisSizingMode = 'AUTO';
  item.counterAxisSizingMode = 'AUTO';
  board.appendChild(item);
  const chip = figma.createRectangle();
  chip.resize(swatch, swatch);
  chip.cornerRadius = 8;
  chip.fills = [{ type: 'SOLID', color: { r: color.r, g: color.g, b: color.b }, opacity: color.a ?? 1 }];
  chip.strokes = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 }, opacity: 0.08 }];
  item.appendChild(chip);
  for (const [text, style] of [[variable.name, 'Medium'], [hex(color), 'Regular']]) {
    const label = figma.createText();
    item.appendChild(label);
    label.fontName = { family: 'Inter', style };
    label.characters = text;
    label.fontSize = 12;
  }
  made++;
}
const center = figma.viewport.center;
board.x = Math.round(center.x - board.width / 2);
board.y = Math.round(center.y - board.height / 2);
({ swatches: made, frame: board.id })
`;

export const PLUGIN_STARTERS: PluginStarter[] = [
    {
        key: 'sticky-grid', name: 'Grid of stickies from lines', icon: 'sticky-note', placement: 'TOOLBAR',
        description: 'Paste a list: every line becomes a sticky note, laid out in a grid inside a section.',
        inputs: [
            { key: 'lines', label: 'Lines (one sticky per line)', type: 'text', default: 'First idea\nSecond idea\nThird idea' },
            { key: 'columns', label: 'Columns', type: 'number', default: 4 },
            { key: 'color', label: 'Color', type: 'select', options: ['Yellow', 'Blue', 'Green', 'Pink', 'Orange', 'Purple'], default: 'Yellow' },
            { key: 'title', label: 'Section name', type: 'text', default: 'Stickies' },
        ],
        code: STICKY_GRID,
    },
    {
        key: 'rename-layers', name: 'Rename layers by pattern', icon: 'text-cursor-input', placement: 'MENU',
        description: 'Rename the selected layers (or the page\'s top-level layers) with a pattern such as "Card {nn}".',
        inputs: [
            { key: 'pattern', label: 'Pattern ({name}, {n}, {nn}, {type})', type: 'text', default: '{name} {n}' },
            { key: 'start', label: 'Start at', type: 'number', default: 1 },
            { key: 'find', label: 'Only names matching (regular expression)', type: 'text', default: '' },
        ],
        code: RENAME_LAYERS,
    },
    {
        key: 'color-palette', name: 'Color palette from variables', icon: 'palette', placement: 'MENU',
        description: 'Draw a swatch with name and hex value for every color variable of the board.',
        inputs: [
            { key: 'columns', label: 'Columns', type: 'number', default: 6 },
            { key: 'size', label: 'Swatch size', type: 'number', default: 96 },
            { key: 'title', label: 'Frame name', type: 'text', default: 'Color palette' },
        ],
        code: PALETTE,
    },
];

export const starterByKey = (key: string) => PLUGIN_STARTERS.find((s) => s.key === key) ?? null;
