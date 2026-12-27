import { lookup as dnsLookup, LookupAddress } from 'dns';
import { BlockList, isIP } from 'net';
import { Agent, fetch as undiciFetch, Headers, RequestInit as UndiciRequestInit, Response as UndiciResponse } from 'undici';

/**
 * SSRF protection for every outbound request to a URL that a user, an organization or an external party controls
 * (outbound webhooks, integration base URLs, imports, link previews).
 *
 * - `checkOutboundUrl(url)`: syntax + scheme + host checks (no DNS). Use it when a URL is saved.
 * - `safeFetch(url, init)`: fetch whose DNS answers are checked inside the connection itself (so DNS rebinding
 *   cannot swap in a private address after the check), with redirects followed manually and re-checked per hop.
 *
 * Blocked: loopback, private (RFC 1918), CGNAT, link-local incl. cloud metadata (169.254.169.254), multicast,
 * reserved, IPv6 loopback / ULA (fc00::/7) / link-local, IPv4-mapped forms of all of these, `localhost`,
 * `*.local`, `*.internal`, `*.localhost`. Only http(s) on default or common ports.
 *
 * `NODE_ENV=local`, or `ALLOW_PRIVATE_OUTBOUND_URLS=true` on a developer machine (e.g. the API run with `.env.staging`
 * locally), allows http and private addresses so webhooks can be tested against a local receiver. The flag is ignored
 * when `NODE_ENV=production`; never set it on a deployed server.
 */

export class UnsafeUrlError extends Error {
    readonly code = 'unsafe_url';
    constructor(message: string) {
        super(message);
        this.name = 'UnsafeUrlError';
    }
}

const blocked = new BlockList();
for (const [net, prefix] of [
    ['0.0.0.0', 8],
    ['10.0.0.0', 8],
    ['100.64.0.0', 10],
    ['127.0.0.0', 8],
    ['169.254.0.0', 16],
    ['172.16.0.0', 12],
    ['192.0.0.0', 24],
    ['192.0.2.0', 24],
    ['192.88.99.0', 24],
    ['192.168.0.0', 16],
    ['198.18.0.0', 15],
    ['198.51.100.0', 24],
    ['203.0.113.0', 24],
    ['224.0.0.0', 4],
    ['240.0.0.0', 4],
] as const) blocked.addSubnet(net, prefix, 'ipv4');
for (const [net, prefix] of [
    ['::', 128],
    ['::1', 128],
    ['64:ff9b::', 96],
    ['100::', 64],
    ['2001:db8::', 32],
    ['fc00::', 7],
    ['fe80::', 10],
    ['fec0::', 10],
    ['ff00::', 8],
] as const) blocked.addSubnet(net, prefix, 'ipv6');

const BLOCKED_HOST_SUFFIXES = ['.local', '.internal', '.localhost', '.localdomain', '.home.arpa'];
const MAX_REDIRECTS = 3;

const allowPrivate = () => process.env.NODE_ENV === 'local' || (process.env.ALLOW_PRIVATE_OUTBOUND_URLS === 'true' && process.env.NODE_ENV !== 'production');

/** True when an IP literal points at a non-public address. */
export function isPrivateAddress(ip: string): boolean {
    const clean = ip.replace(/^\[|\]$/g, '').split('%')[0];
    const family = isIP(clean);
    if (family === 4) return blocked.check(clean, 'ipv4');
    if (family === 6) {
        const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(clean) ?? /^::(\d+\.\d+\.\d+\.\d+)$/.exec(clean);
        if (mapped) return blocked.check(mapped[1], 'ipv4');
        const hexMapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(clean);
        if (hexMapped) {
            const hi = parseInt(hexMapped[1], 16);
            const lo = parseInt(hexMapped[2], 16);
            return blocked.check(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`, 'ipv4');
        }
        return blocked.check(clean, 'ipv6');
    }
    return true; // not an IP: callers only pass resolved addresses here
}

/** Returns a problem message for a URL that must not be fetched, or null. Does not resolve DNS. */
export function checkOutboundUrl(raw: string): string | null {
    let url: URL;
    try {
        url = new URL(raw);
    } catch {
        return 'The URL is not valid';
    }
    const local = allowPrivate();
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) return 'The URL must use https';
    if (url.username || url.password) return 'URLs with credentials are not allowed';
    if (local) return null;
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
    if (!host || host === 'localhost' || BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s))) return 'Private network URLs are not allowed';
    if (isIP(host) && isPrivateAddress(host)) return 'Private network URLs are not allowed';
    // Decimal / octal / hex IPv4 forms (http://2130706433/, http://0x7f.1/) are normalised by URL to dotted form,
    // so the isIP check above covers them. A bare single-label host (no dot) is an intranet name.
    if (!isIP(host) && !host.includes('.')) return 'Private network URLs are not allowed';
    return null;
}

/** Throws UnsafeUrlError when checkOutboundUrl finds a problem. */
export function assertOutboundUrl(raw: string): URL {
    const problem = checkOutboundUrl(raw);
    if (problem) throw new UnsafeUrlError(problem);
    return new URL(raw);
}

/**
 * DNS lookup used by the outbound connection: every resolved address must be public, otherwise the connection
 * fails. Because the check runs in the socket's own lookup there is no window for DNS rebinding.
 */
export function guardedLookup(hostname: string, options: any, callback: (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void) {
    dnsLookup(hostname, { ...options, all: true }, (err, addresses: LookupAddress[]) => {
        if (err) return callback(err, '', 0);
        const list = Array.isArray(addresses) ? addresses : [];
        if (!list.length) return callback(Object.assign(new Error(`No address for ${hostname}`), { code: 'ENOTFOUND' }), '', 0);
        if (!allowPrivate() && list.some((a) => isPrivateAddress(a.address))) {
            return callback(new UnsafeUrlError('The hostname resolves to a private network address'), '', 0);
        }
        if (options?.all) return callback(null, list);
        callback(null, list[0].address, list[0].family);
    });
}

const agent = new Agent({ connect: { lookup: guardedLookup as any }, connectTimeout: 10_000 });

export type SafeFetchInit = Omit<UndiciRequestInit, 'dispatcher' | 'redirect'> & {
    /** Follow up to 3 redirects (each hop re-checked). Default false: a 3xx is returned as is. */
    followRedirects?: boolean;
    /** Abort after this many ms (default 15 s) unless a `signal` is given. */
    timeoutMs?: number;
};

/**
 * fetch() for user-controlled URLs. Throws UnsafeUrlError for blocked targets (before or during connection).
 * Compatible with the WHATWG fetch signature, so it can be passed as `fetch` to SDKs.
 */
export async function safeFetch(input: string | URL, init: SafeFetchInit = {}): Promise<UndiciResponse> {
    const { followRedirects = false, timeoutMs = 15_000, ...rest } = init;
    const signal = rest.signal ?? AbortSignal.timeout(timeoutMs);
    let url = assertOutboundUrl(String(input));
    let requestInit: UndiciRequestInit = { ...rest, signal, dispatcher: agent, redirect: 'manual' };
    for (let hop = 0; ; hop++) {
        const res = await undiciFetch(url, requestInit).catch((error: Error & { cause?: unknown }) => {
            // The connection's lookup rejected the address: surface the SSRF error itself, not "fetch failed".
            throw error?.cause instanceof UnsafeUrlError ? error.cause : error;
        });
        const location = res.headers.get('location');
        if (!followRedirects || res.status < 300 || res.status >= 400 || !location) return res;
        if (hop >= MAX_REDIRECTS) throw new UnsafeUrlError('Too many redirects');
        await res.body?.cancel().catch(() => undefined);
        const next = assertOutboundUrl(new URL(location, url).toString());
        if (next.origin !== url.origin) {
            // Like browsers: credentials never follow a redirect to another origin.
            const headers = new Headers(requestInit.headers as any);
            headers.delete('authorization');
            headers.delete('cookie');
            headers.delete('proxy-authorization');
            requestInit = { ...requestInit, headers };
        }
        url = next;
        // 303 (and 301/302 after POST, like browsers) continue as GET without a body.
        if (res.status === 303 || ((res.status === 301 || res.status === 302) && requestInit.method && requestInit.method.toUpperCase() !== 'GET')) {
            requestInit = { ...requestInit, method: 'GET', body: undefined };
        }
    }
}

/** A `fetch` for SDKs that accept one (e.g. AI SDK providers with a custom base URL). */
export const safeFetchForSdk = ((input: any, init?: any) => {
    const url = typeof input === 'string' || input instanceof URL ? String(input) : input.url;
    return safeFetch(url, { ...(init ?? {}), followRedirects: true });
}) as unknown as typeof fetch;

/**
 * Resolve a host that an organization configured for a non-HTTP connection (an SMTP server) to ONE public IP address.
 * Connect to the returned address (not the hostname) so DNS cannot be rebound to a private address after the check;
 * keep the hostname for TLS (SNI and certificate check). Throws UnsafeUrlError for private or local targets.
 */
export async function resolvePublicHost(rawHost: string): Promise<string> {
    const host = rawHost.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
    if (!host) throw new UnsafeUrlError('The host is empty');
    const local = allowPrivate();
    if (!local && (host === 'localhost' || BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s)) || (!isIP(host) && !host.includes('.')))) {
        throw new UnsafeUrlError('Private network hosts are not allowed');
    }
    const addresses = isIP(host)
        ? [{ address: host, family: isIP(host) }]
        : await new Promise<LookupAddress[]>((resolve, reject) => dnsLookup(host, { all: true }, (err, list) => (err ? reject(err) : resolve(list))));
    if (!addresses.length) throw Object.assign(new Error(`No address for ${host}`), { code: 'ENOTFOUND' });
    if (!local && addresses.some((a) => isPrivateAddress(a.address))) throw new UnsafeUrlError('The host resolves to a private network address');
    return addresses[0].address;
}
