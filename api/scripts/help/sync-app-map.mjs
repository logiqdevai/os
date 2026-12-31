#!/usr/bin/env node
/**
 * Generates api/src/assets/help/_app-map.json from the web app's own navigation and route files:
 *   - app/src/config/apps/modules/*.app.ts  → apps (rail entries), their nav items, labels and permission keys
 *   - app/src/routes/module-routes.tsx + app/src/pages/<area>/routes.tsx → every in-app route pattern
 *   - app/src/routes/public-routes.tsx → public route patterns
 *
 * The help service serves the map to the Guide and the in-app assistant (which links the user to the right screen and
 * only offers screens the user can open), and check-help.mjs validates every link in the help articles against it.
 * Run after changing app navigation or routes:  node scripts/help/sync-app-map.mjs   (from api/)
 * Don't edit the JSON by hand.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const API = resolve(here, '..', '..');
const APP_SRC = resolve(API, '..', 'app', 'src');
const OUT = join(API, 'src', 'assets', 'help', '_app-map.json');

const read = (p) => readFileSync(p, 'utf8');
const str = (src, key) => src.match(new RegExp(`\\b${key}:\\s*"([^"]*)"`))?.[1] ?? null;
const list = (raw) => (raw ? [...raw.matchAll(/"([^"]+)"/g)].map((m) => m[1]) : []);

// --- Apps (rail entries) -----------------------------------------------------------------------------------------------
function parseApp(file) {
    const src = read(file);
    const head = src.split(/\bnav:\s*\[/)[0];
    const app = {
        id: str(head, 'id'),
        label: str(head, 'label'),
        basePath: str(head, 'basePath'),
        module: str(head, 'module'),
        hidden: /\bhidden:\s*true/.test(head),
        viewPermissions: list(head.match(/viewPermissions:\s*\[([^\]]*)\]/)?.[1]),
        newAction: null,
        nav: [],
    };
    const na = head.match(/newAction:\s*\{([^}]*)\}/);
    if (na) app.newAction = { label: str(na[1], 'label'), to: str(na[1], 'to'), permission: str(na[1], 'permission') };
    const navSrc = src.split(/\bnav:\s*\[/)[1] ?? '';
    let section = null;
    for (const line of navSrc.split('\n')) {
        const sec = line.match(/\{\s*label:\s*"([^"]+)",\s*items:/);
        if (sec) section = sec[1];
        else if (/\{\s*items:/.test(line)) section = null;
        for (const item of line.matchAll(/\{\s*label:\s*"([^"]+)",\s*to:\s*"([^"]+)"([^}]*)\}/g)) {
            app.nav.push({ section, label: item[1], to: item[2], permissions: list(item[3].match(/permissions:\s*\[([^\]]*)\]/)?.[1]) });
        }
    }
    return app;
}

const camel = (id) => id.replace(/-([a-z])/g, (_m, c) => c.toUpperCase());
const appsDir = join(APP_SRC, 'config', 'apps', 'modules');
const order = read(join(APP_SRC, 'config', 'apps', 'index.ts'));
const apps = readdirSync(appsDir)
    .filter((f) => f.endsWith('.app.ts'))
    .map((f) => parseApp(join(appsDir, f)))
    .filter((a) => a.id && a.basePath)
    .sort((a, b) => order.indexOf(`${camel(a.id)}App`) - order.indexOf(`${camel(b.id)}App`) || a.id.localeCompare(b.id));

// --- Routes -------------------------------------------------------------------------------------------------------------
const join2 = (base, rel) => (rel === '' ? base : `${base}/${rel}`.replace(/\/+/g, '/'));
const routes = new Set();
const moduleRoutes = read(join(APP_SRC, 'routes', 'module-routes.tsx'));
for (const m of moduleRoutes.matchAll(/path:\s*"([a-z0-9-]+)\/\*",\s*Component:\s*lazy\(\(\)\s*=>\s*import\("@\/pages\/([a-z0-9-]+)\/routes"\)\)/g)) {
    const base = `/${m[1]}`;
    routes.add(base);
    const file = join(APP_SRC, 'pages', m[2], 'routes.tsx');
    if (!existsSync(file)) continue;
    for (const p of read(file).matchAll(/<Route\s+path="([^"]+)"/g)) {
        // `channels/*` hands the rest to a nested router: its own base path is a real screen.
        const rel = p[1].replace(/\/?\*$/, '');
        if (rel && rel !== '*') routes.add(join2(base, rel));
    }
}
const publicRoutes = [];
for (const m of read(join(APP_SRC, 'routes', 'public-routes.tsx')).matchAll(/\{\s*path:\s*"([^"]+)"/g)) {
    if (m[1].endsWith('/*')) continue;
    publicRoutes.push(m[1]);
}
for (const extra of ['/guide', '/guide/:category', '/guide/:category/:slug', '/api-reference', '/api-reference/:tag', '/api-reference/:tag/:slug', '/auth/sign-in', '/auth/sign-up']) publicRoutes.push(extra);

const map = {
    generated_by: 'api/scripts/help/sync-app-map.mjs — do not edit by hand',
    apps,
    routes: [...routes].sort(),
    public_routes: [...new Set(publicRoutes)].sort(),
};
writeFileSync(OUT, `${JSON.stringify(map, null, 2)}\n`);
console.log(`App map: ${apps.length} apps, ${map.routes.length} app routes, ${map.public_routes.length} public routes → ${OUT}`);
