import { generateKeyPairSync, randomBytes, sign, X509Certificate } from 'crypto';

/**
 * Self-signed X.509 certificate + RSA key for a SAML service provider (01 §69 single logout). IdPs need the SP's public
 * certificate (from the SP metadata) to check signed LogoutRequest / LogoutResponse messages; a CA-issued certificate
 * adds nothing here, so each provider gets its own 2048-bit key and a 10-year self-signed certificate (DER built below:
 * Node has no certificate builder).
 */
export function generateSpCertificate(commonName: string): { certificate: string; private_key: string } {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const spki = publicKey.export({ type: 'spki', format: 'der' });
    const sha256WithRsa = seq(oid('1.2.840.113549.1.1.11'), Buffer.from([0x05, 0x00]));
    const name = seq(set(seq(oid('2.5.4.3'), tlv(0x0c, Buffer.from(commonName.slice(0, 64), 'utf8')))));
    const notBefore = new Date(Date.now() - 60_000);
    const notAfter = new Date(notBefore.getTime() + 10 * 365 * 86400_000);
    const serial = randomBytes(16);
    serial[0] &= 0x7f; // positive INTEGER
    const tbs = seq(tlv(0xa0, integer(Buffer.from([2]))), integer(serial), sha256WithRsa, name, seq(utcTime(notBefore), utcTime(notAfter)), name, spki);
    const signature = sign('sha256', tbs, privateKey);
    const der = seq(tbs, sha256WithRsa, tlv(0x03, Buffer.concat([Buffer.from([0]), signature])));
    const certificate = `-----BEGIN CERTIFICATE-----\n${der.toString('base64').match(/.{1,64}/g)!.join('\n')}\n-----END CERTIFICATE-----`;
    // Parse once: a malformed DER fails here, not at the identity provider.
    new X509Certificate(certificate);
    return { certificate, private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString() };
}

function length(n: number) {
    if (n < 0x80) return Buffer.from([n]);
    const bytes: number[] = [];
    for (let v = n; v > 0; v >>= 8) bytes.unshift(v & 0xff);
    return Buffer.from([0x80 | bytes.length, ...bytes]);
}
const tlv = (tag: number, ...parts: Buffer[]) => {
    const body = Buffer.concat(parts);
    return Buffer.concat([Buffer.from([tag]), length(body.length), body]);
};
const seq = (...parts: Buffer[]) => tlv(0x30, ...parts);
const set = (...parts: Buffer[]) => tlv(0x31, ...parts);
const integer = (value: Buffer) => tlv(0x02, value[0] & 0x80 ? Buffer.concat([Buffer.from([0]), value]) : value);
function oid(dotted: string) {
    const [a, b, ...rest] = dotted.split('.').map(Number);
    const bytes = [40 * a + b];
    for (const part of rest) {
        const enc = [part & 0x7f];
        for (let v = part >> 7; v > 0; v >>= 7) enc.unshift((v & 0x7f) | 0x80);
        bytes.push(...enc);
    }
    return tlv(0x06, Buffer.from(bytes));
}
/** UTCTime (YYMMDDHHMMSSZ); valid until 2049, which a 10-year certificate never reaches before then is re-generated. */
const utcTime = (d: Date) => tlv(0x17, Buffer.from(d.toISOString().replace(/[-:T]/g, '').slice(2, 14) + 'Z', 'ascii'));
