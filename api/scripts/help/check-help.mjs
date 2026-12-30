#!/usr/bin/env node
/**
 * Validates the Guide articles in api/src/assets/help (see _authoring.md). Fails (exit 1) on:
 *   - missing / unknown frontmatter keys, unknown category folders, duplicate slugs,
 *   - app links that match no route in _app-map.json, /guide links to missing articles or categories,
 *   - permission keys missing from the permission catalog, MCP tools no module registers, unknown `related` slugs.
 * Run from api/:  npm run help:check
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const API = resolve(here, '..', '..');
const HELP = join(API, 'src', 'assets', 'help');

// Same parser as src/modules/help/help-content.utils.ts (parseArticleSource).
function parseFrontmatter(source) {
    const m = source.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
    if (!m) return null;
    const data = {};
    for (const line of m[1].split('\n')) {
        if (!line.trim()) continue;
        const kv = line.match(/^([a-z_]+):\s*(.*)$/);
        if (!kv) return { error: `bad frontmatter line "${line}"` };
        const raw = kv[2].trim();
        data[kv[1]] = raw.startsWith('[') ? raw.replace(/^\[|\]$/g, '').split(',').map((s) => s.trim()).filter(Boolean) : raw;
    }
    return { data, body: m[2] };
}

const KEYS = new Set(['title', 'summary', 'order', 'keywords', 'permissions', 'mcp_tools', 'related']);
const errors = [];
const fail = (file, msg) => errors.push(`${file}: ${msg}`);

const categories = JSON.parse(readFileSync(join(HELP, '_categories.json'), 'utf8'));
const categorySlugs = new Set(categories.map((c) => c.slug));
const appMap = JSON.parse(readFileSync(join(HELP, '_app-map.json'), 'utf8'));
const routePatterns = [...appMap.routes, ...appMap.public_routes].map((r) => new RegExp(`^${r.replace(/:[a-zA-Z]+/g, '[^/]+')}/?$`));

// Permission keys and MCP tool names, straight from the source.
const catalog = readFileSync(join(API, 'prisma', 'seed', 'permission-catalog.ts'), 'utf8');
const permissionKeys = new Set([...catalog.matchAll(/key:\s*'([a-z0-9_.]+)'/g)].map((m) => m[1]));
// crud(Module, 'prefix', 'resource', [extra]) entries.
for (const m of catalog.matchAll(/crud\(ModuleKey\.[A-Z_]+,\s*'([a-z_]+)',\s*'([a-z_]+)'(?:,\s*\[([^\]]*)\])?/g)) {
    for (const action of ['read', 'create', 'update', 'delete', 'archive', 'export', ...[...(m[3] ?? '').matchAll(/'([a-z_]+)'/g)].map((x) => x[1])]) {
        permissionKeys.add(`${m[1]}.${m[2]}.${action}`);
    }
}
const toolNames = new Set();
const walk = (dir) => {
    for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(mcp|module)\.ts$/.test(name)) for (const m of readFileSync(p, 'utf8').matchAll(/name:\s*'([a-z0-9_]+)'/g)) toolNames.add(m[1]);
    }
};
walk(join(API, 'src'));
// Trash tools are generated per app from TRASH_APPS (src/modules/trash/trash.bootstrap.ts): `<mcp_prefix>_trash_*`.
for (const m of readFileSync(join(API, 'src', 'shared', 'trash', 'trash.constants.ts'), 'utf8').matchAll(/mcp_prefix:\s*'([a-z0-9_]+)'/g)) {
    for (const suffix of ['list', 'restore', 'purge', 'empty', 'retention_update']) toolNames.add(`${m[1]}_trash_${suffix}`);
}
for (const m of readFileSync(join(API, 'src', 'modules', 'trash', 'trash.bootstrap.ts'), 'utf8').matchAll(/name:\s*'([a-z0-9_]+)'/g)) toolNames.add(m[1]);

const articles = [];
for (const folder of readdirSync(HELP)) {
    const dir = join(HELP, folder);
    if (folder.startsWith('_') || !statSync(dir).isDirectory()) continue;
    if (!categorySlugs.has(folder)) fail(folder, 'folder is not a category in _categories.json');
    for (const file of readdirSync(dir)) {
        if (!file.endsWith('.md') || file.startsWith('_')) continue;
        const rel = `${folder}/${file}`;
        const parsed = parseFrontmatter(readFileSync(join(dir, file), 'utf8'));
        if (!parsed) { fail(rel, 'missing frontmatter'); continue; }
        if (parsed.error) { fail(rel, parsed.error); continue; }
        articles.push({ rel, category: folder, slug: file.replace(/\.md$/, ''), ...parsed });
    }
}

const slugs = new Map();
for (const a of articles) {
    if (slugs.has(a.slug)) fail(a.rel, `duplicate slug (also ${slugs.get(a.slug)})`);
    slugs.set(a.slug, a.rel);
}
const articleBySlug = new Map(articles.map((a) => [a.slug, a]));

const asList = (v) => (Array.isArray(v) ? v : v ? [v] : []);
for (const a of articles) {
    for (const key of Object.keys(a.data)) if (!KEYS.has(key)) fail(a.rel, `unknown frontmatter key "${key}"`);
    if (!a.data.title) fail(a.rel, 'title is required');
    if (!a.data.summary) fail(a.rel, 'summary is required');
    if (a.data.order && Number.isNaN(Number(a.data.order))) fail(a.rel, 'order must be a number');
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(a.slug)) fail(a.rel, 'file name must be kebab-case');
    if (a.body.trim().length < 80) fail(a.rel, 'body is too short');
    for (const p of asList(a.data.permissions)) if (!permissionKeys.has(p)) fail(a.rel, `unknown permission key "${p}"`);
    for (const t of asList(a.data.mcp_tools)) if (!toolNames.has(t)) fail(a.rel, `unknown MCP tool "${t}"`);
    for (const r of asList(a.data.related)) if (!articleBySlug.has(r)) fail(a.rel, `unknown related article "${r}"`);
    for (const m of a.body.matchAll(/\]\((\/[^)\s]*)\)/g)) {
        const path = m[1].split(/[?#]/)[0];
        const guide = path.match(/^\/guide(?:\/([^/]+))?(?:\/([^/]+))?\/?$/);
        if (guide) {
            if (guide[1] && !categorySlugs.has(guide[1])) fail(a.rel, `link to unknown Guide category ${path}`);
            if (guide[2] && articleBySlug.get(guide[2])?.category !== guide[1]) fail(a.rel, `link to unknown Guide article ${path}`);
            continue;
        }
        if (!routePatterns.some((re) => re.test(path))) fail(a.rel, `link to unknown app route ${path}`);
    }
    if (/\]\(https?:\/\/(os\.)?logiqdev\.com/.test(a.body)) fail(a.rel, 'use root-relative app links, not absolute logiqdev.com URLs');
}

const perCategory = Object.fromEntries(categories.map((c) => [c.slug, articles.filter((a) => a.category === c.slug).length]));
if (errors.length) {
    console.error(`Guide check failed (${errors.length}):\n${errors.map((e) => `  - ${e}`).join('\n')}`);
    process.exit(1);
}
console.log(`Guide OK: ${articles.length} articles. ${Object.entries(perCategory).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
