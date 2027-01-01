/** IPv4 address vs exact IP or CIDR range (also used by the organization security policy IP allow-list). */
export function ipMatches(ip: string, range: string): boolean {
    const clean = ip.replace(/^::ffff:/, '');
    if (!range.includes('/')) return clean === range;
    const [base, bitsRaw] = range.split('/');
    const bits = Number(bitsRaw);
    const toInt = (v: string) => v.split('.').reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
    if (!/^\d+\.\d+\.\d+\.\d+$/.test(clean) || !/^\d+\.\d+\.\d+\.\d+$/.test(base)) return false;
    const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
    return (toInt(clean) & mask) === (toInt(base) & mask);
}
