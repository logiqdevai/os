// Browser stand-ins for the few `node:path` / `node:url` / `node:process` exports `unifont` (OpenPencil's web-font loader, Boards)
// imports at its top level. They are only called by unifont's local npm-package provider, which never runs in the
// browser; Vite's empty built-in stub has no named exports, so without these the production build fails.
// Only `unifont` gets these (see vite.config.ts).

const normalize = (p) => p.replace(/\\/g, '/');

export function isAbsolute(p) {
    return /^([a-zA-Z]:)?\//.test(normalize(p));
}

export function dirname(p) {
    const s = normalize(p).replace(/\/+$/, '');
    const i = s.lastIndexOf('/');
    if (i < 0) return '.';
    return i === 0 ? '/' : s.slice(0, i);
}

export function relative(from, to) {
    const a = normalize(from).split('/').filter(Boolean);
    const b = normalize(to).split('/').filter(Boolean);
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    return [...Array(a.length - i).fill('..'), ...b.slice(i)].join('/');
}

export function fileURLToPath(url) {
    const u = typeof url === 'string' ? new URL(url) : url;
    if (u.protocol !== 'file:') throw new TypeError('The URL must be of scheme file');
    return decodeURIComponent(u.pathname);
}

export function pathToFileURL(path) {
    return new URL(`file://${encodeURI(normalize(path).startsWith('/') ? normalize(path) : `/${normalize(path)}`)}`);
}

// node:process — unifont reads proxy variables from it; a browser has none.
export const env = {};
