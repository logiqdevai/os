import { readFileSync } from 'node:fs';
import { BlockList, isIP } from 'node:net';

/**
 * Offline IP → country lookup (ISO 3166-1 alpha-2) for the organization security policy's country allow-list.
 *
 * Data: `@ip-location-db/geo-whois-asn-country` (CC0, with RIR statistics from the NRO under CC BY 4.0, attribution
 * to nro.net). It is bundled with the package, so no key, network call or external service is needed. The ranges are
 * loaded lazily on the first lookup (about half a second) and kept in memory as sorted arrays for binary search.
 *
 * Only the client address is used, never a country header: clients reach the API directly, so a header could be forged.
 */

const PACKAGE = '@ip-location-db/geo-whois-asn-country';

/** Private, loopback, link-local, CGNAT, documentation and other reserved ranges: never a country (the WHOIS data lists some). */
const RESERVED = new BlockList();
for (const [net, bits] of [
    ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24],
    ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) RESERVED.addSubnet(net, bits, 'ipv4');
for (const [net, bits] of [['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['2001:db8::', 32]] as const) RESERVED.addSubnet(net, bits, 'ipv6');

interface V4Table { starts: Uint32Array; ends: Uint32Array; countries: string[] }
interface V6Table { starts: bigint[]; ends: bigint[]; countries: string[] }

let v4: V4Table | null = null;
let v6: V6Table | null = null;

function dataFile(name: string): string {
    return require.resolve(`${PACKAGE}/${name}`);
}

function loadV4(): V4Table {
    if (v4) return v4;
    const lines = readFileSync(dataFile('geo-whois-asn-country-ipv4-num.csv'), 'utf8').split('\n').filter(Boolean);
    const starts = new Uint32Array(lines.length);
    const ends = new Uint32Array(lines.length);
    const countries: string[] = new Array(lines.length);
    lines.forEach((line, i) => {
        const [s, e, c] = line.split(',');
        starts[i] = Number(s);
        ends[i] = Number(e);
        countries[i] = c.trim();
    });
    v4 = { starts, ends, countries };
    return v4;
}

function loadV6(): V6Table {
    if (v6) return v6;
    const lines = readFileSync(dataFile('geo-whois-asn-country-ipv6-num.csv'), 'utf8').split('\n').filter(Boolean);
    const starts: bigint[] = new Array(lines.length);
    const ends: bigint[] = new Array(lines.length);
    const countries: string[] = new Array(lines.length);
    lines.forEach((line, i) => {
        const [s, e, c] = line.split(',');
        starts[i] = BigInt(s);
        ends[i] = BigInt(e);
        countries[i] = c.trim();
    });
    v6 = { starts, ends, countries };
    return v6;
}

/** Index of the last range whose start is <= value, or -1. */
function search<T extends number | bigint>(starts: ArrayLike<T>, value: T): number {
    let lo = 0;
    let hi = starts.length - 1;
    let found = -1;
    while (lo <= hi) {
        const mid = (lo + hi) >>> 1;
        if (starts[mid] <= value) {
            found = mid;
            lo = mid + 1;
        } else hi = mid - 1;
    }
    return found;
}

export function ipv4ToNumber(ip: string): number {
    return ip.split('.').reduce((acc, part) => acc * 256 + Number(part), 0);
}

export function ipv6ToBigInt(ip: string): bigint {
    let address = ip.split('%')[0];
    // Embedded IPv4 tail (e.g. 64:ff9b::1.2.3.4) → two hex groups.
    const v4Tail = address.match(/(\d+\.\d+\.\d+\.\d+)$/);
    if (v4Tail) {
        const n = ipv4ToNumber(v4Tail[1]);
        address = address.slice(0, -v4Tail[1].length) + `${(n >>> 16).toString(16)}:${(n & 0xffff).toString(16)}`;
    }
    const [head, tail] = address.split('::');
    const headParts = head ? head.split(':') : [];
    const tailParts = tail !== undefined && tail !== '' ? tail.split(':') : [];
    const missing = address.includes('::') ? 8 - headParts.length - tailParts.length : 0;
    const groups = [...headParts, ...new Array(missing).fill('0'), ...tailParts];
    return groups.reduce((acc, g) => (acc << 16n) + BigInt(parseInt(g || '0', 16)), 0n);
}

/** Country code of a public IP address, or null (private, loopback, reserved or unknown addresses). */
export function countryOfIp(ip: string | null | undefined): string | null {
    if (!ip) return null;
    const clean = ip.trim().replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/i, '');
    const family = isIP(clean);
    if (family && RESERVED.check(clean, family === 4 ? 'ipv4' : 'ipv6')) return null;
    if (family === 4) {
        const table = loadV4();
        const n = ipv4ToNumber(clean);
        const i = search(table.starts, n);
        return i >= 0 && n <= table.ends[i] ? table.countries[i] : null;
    }
    if (family === 6) {
        const table = loadV6();
        const n = ipv6ToBigInt(clean);
        const i = search(table.starts, n);
        return i >= 0 && n <= table.ends[i] ? table.countries[i] : null;
    }
    return null;
}
