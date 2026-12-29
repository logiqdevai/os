/**
 * 12 §56 End-to-end encryption — browser cryptography (Web Crypto only, no library).
 *
 * - Identity: an X25519 key pair (key agreement) and an Ed25519 key pair (signatures) per person and organization.
 * - The private keys are encrypted with a random master key; the master key is wrapped twice: by a key derived from the
 *   passphrase (PBKDF2-SHA-256) and by a key derived from the recovery key (HKDF-SHA-256). The server stores only these.
 * - Conversations use a random 256-bit key per epoch, sealed for every member key set: an ephemeral X25519 key and the
 *   recipient's public key → HKDF → AES-256-GCM, signed by the wrapper's Ed25519 key.
 * - Messages, drafts and files are AES-256-GCM encrypted; the additional data binds a ciphertext to its organization,
 *   conversation, message, epoch and sender key. The sender signs the plain text (moderation reports can prove authorship).
 *
 * The strings used for signatures must stay identical to api/src/modules/messaging/utils/e2ee.utils.ts.
 */

const subtle = globalThis.crypto.subtle;
export const E2EE_ALGORITHM = "AES-256-GCM/v1";
export const PBKDF2_ITERATIONS = 600_000;

export interface Sealed {
    iv: string;
    ciphertext: string;
}

// ------------------------------------------------------------------------------------------------
// Encoding
// ------------------------------------------------------------------------------------------------

const utf8 = new TextEncoder();
const utf8d = new TextDecoder();

export function toB64(bytes: ArrayBuffer | Uint8Array): string {
    const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let s = "";
    for (let i = 0; i < view.length; i += 0x8000) s += String.fromCharCode(...view.subarray(i, i + 0x8000));
    return btoa(s);
}

export function fromB64(value: string): Uint8Array<ArrayBuffer> {
    const s = atob(value);
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
}

export const randomBytes = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n));

const concat = (...parts: Uint8Array[]) => {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of parts) {
        out.set(p, o);
        o += p.length;
    }
    return out;
};

const toHex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

// ------------------------------------------------------------------------------------------------
// AES-GCM, KDFs
// ------------------------------------------------------------------------------------------------

const aesKey = (raw: Uint8Array, usages: KeyUsage[] = ["encrypt", "decrypt"]) => subtle.importKey("raw", raw as BufferSource, { name: "AES-GCM" }, false, usages);

async function seal(key: CryptoKey, data: Uint8Array, aad?: string): Promise<Sealed> {
    const iv = randomBytes(12);
    const ct = await subtle.encrypt({ name: "AES-GCM", iv, ...(aad && { additionalData: utf8.encode(aad) }) }, key, data as BufferSource);
    return { iv: toB64(iv), ciphertext: toB64(ct) };
}

async function open(key: CryptoKey, sealed: Sealed, aad?: string): Promise<Uint8Array> {
    const pt = await subtle.decrypt({ name: "AES-GCM", iv: fromB64(sealed.iv), ...(aad && { additionalData: utf8.encode(aad) }) }, key, fromB64(sealed.ciphertext));
    return new Uint8Array(pt);
}

async function passphraseKey(passphrase: string, salt: Uint8Array, iterations: number) {
    const base = await subtle.importKey("raw", utf8.encode(passphrase.normalize("NFKC")), "PBKDF2", false, ["deriveKey"]);
    return subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

async function hkdfKey(secret: Uint8Array, salt: Uint8Array, info: string) {
    const base = await subtle.importKey("raw", secret as BufferSource, "HKDF", false, ["deriveKey"]);
    return subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: salt as BufferSource, info: utf8.encode(info) }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

// ------------------------------------------------------------------------------------------------
// Recovery key: 32 random bytes shown as base32 in groups of four (e.g. "ABCD-EFGH-…").
// ------------------------------------------------------------------------------------------------

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32(bytes: Uint8Array) {
    let bits = 0, value = 0, out = "";
    for (const b of bytes) {
        value = (value << 8) | b;
        bits += 8;
        while (bits >= 5) {
            out += B32[(value >>> (bits - 5)) & 31];
            bits -= 5;
        }
    }
    if (bits > 0) out += B32[(value << (5 - bits)) & 31];
    return out;
}

function unbase32(text: string) {
    let bits = 0, value = 0;
    const out: number[] = [];
    for (const c of text) {
        const i = B32.indexOf(c);
        if (i < 0) throw new Error("invalid recovery key");
        value = (value << 5) | i;
        bits += 5;
        if (bits >= 8) {
            out.push((value >>> (bits - 8)) & 255);
            bits -= 8;
        }
    }
    return new Uint8Array(out);
}

export const formatRecoveryKey = (bytes: Uint8Array) => base32(bytes).match(/.{1,4}/g)!.join("-");

/** Accepts the key with or without dashes, spaces and in any case. */
export function parseRecoveryKey(text: string): Uint8Array {
    const clean = text.toUpperCase().replace(/[^A-Z2-7]/g, "");
    const bytes = unbase32(clean);
    if (bytes.length < 32) throw new Error("invalid recovery key");
    return bytes.slice(0, 32);
}

// ------------------------------------------------------------------------------------------------
// Identity keys
// ------------------------------------------------------------------------------------------------

/** Unlocked keys kept on this device (non-extractable private keys). */
export interface UnlockedKeys {
    keyId: string;
    agreementPrivate: CryptoKey;
    signingPrivate: CryptoKey;
    agreementPublic: string;
    signingPublic: string;
}

/** The key set as the server stores it (all private material wrapped). */
export interface KeyBundle {
    id: string;
    public_agreement_key: string;
    public_signing_key: string;
    fingerprint: string;
    encrypted_private_keys: Sealed;
    master_key_by_passphrase: Sealed;
    passphrase_kdf: { algorithm: "PBKDF2-SHA256"; iterations: number; salt: string };
    master_key_by_recovery: Sealed;
    recovery_kdf: { algorithm: "HKDF-SHA256"; salt: string };
}

export type RegisterKeysBody = Omit<KeyBundle, "id" | "fingerprint">;

const RECOVERY_INFO = "lq-e2ee-recovery|v1";
const PRIVATE_KEYS_AAD = "lq-e2ee-private-keys|v1";

async function wrapWithPassphrase(master: Uint8Array, passphrase: string) {
    const salt = randomBytes(16);
    const key = await passphraseKey(passphrase, salt, PBKDF2_ITERATIONS);
    return { master_key_by_passphrase: await seal(key, master), passphrase_kdf: { algorithm: "PBKDF2-SHA256" as const, iterations: PBKDF2_ITERATIONS, salt: toB64(salt) } };
}

async function wrapWithRecovery(master: Uint8Array) {
    const recovery = randomBytes(32);
    const salt = randomBytes(16);
    const key = await hkdfKey(recovery, salt, RECOVERY_INFO);
    return {
        recoveryKey: formatRecoveryKey(recovery),
        wrapped: { master_key_by_recovery: await seal(key, master), recovery_kdf: { algorithm: "HKDF-SHA256" as const, salt: toB64(salt) } },
    };
}

async function importPrivate(pkcs8: Uint8Array, algorithm: "X25519" | "Ed25519") {
    return subtle.importKey("pkcs8", pkcs8 as BufferSource, { name: algorithm }, false, algorithm === "X25519" ? ["deriveBits"] : ["sign"]);
}

/** A new key set. Returns what to register on the server, the recovery key to show once, and the master key (for re-wrapping right away). */
export async function createKeySet(passphrase: string) {
    const agreement = (await subtle.generateKey({ name: "X25519" }, true, ["deriveBits"])) as CryptoKeyPair;
    const signing = (await subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const agreementPublic = toB64(await subtle.exportKey("raw", agreement.publicKey));
    const signingPublic = toB64(await subtle.exportKey("raw", signing.publicKey));
    const privateJson = JSON.stringify({ a: toB64(await subtle.exportKey("pkcs8", agreement.privateKey)), s: toB64(await subtle.exportKey("pkcs8", signing.privateKey)) });
    const master = randomBytes(32);
    const encrypted_private_keys = await seal(await aesKey(master), utf8.encode(privateJson), PRIVATE_KEYS_AAD);
    const { recoveryKey, wrapped } = await wrapWithRecovery(master);
    const body: RegisterKeysBody = {
        public_agreement_key: agreementPublic,
        public_signing_key: signingPublic,
        encrypted_private_keys,
        ...(await wrapWithPassphrase(master, passphrase)),
        ...wrapped,
    };
    return { body, recoveryKey, master };
}

/** Wrong passphrase or recovery key (AES-GCM refuses to open). */
export class WrongSecretError extends Error {
    constructor() {
        super("wrong secret");
    }
}

async function unlockWithMaster(bundle: KeyBundle, master: Uint8Array): Promise<UnlockedKeys> {
    const json = JSON.parse(utf8d.decode(await open(await aesKey(master), bundle.encrypted_private_keys, PRIVATE_KEYS_AAD))) as { a: string; s: string };
    return {
        keyId: bundle.id,
        agreementPrivate: await importPrivate(fromB64(json.a), "X25519"),
        signingPrivate: await importPrivate(fromB64(json.s), "Ed25519"),
        agreementPublic: bundle.public_agreement_key,
        signingPublic: bundle.public_signing_key,
    };
}

export async function masterFromPassphrase(bundle: KeyBundle, passphrase: string) {
    const key = await passphraseKey(passphrase, fromB64(bundle.passphrase_kdf.salt), bundle.passphrase_kdf.iterations);
    try {
        return await open(key, bundle.master_key_by_passphrase);
    } catch {
        throw new WrongSecretError();
    }
}

export async function masterFromRecovery(bundle: KeyBundle, recoveryKey: string) {
    let bytes: Uint8Array;
    try {
        bytes = parseRecoveryKey(recoveryKey);
    } catch {
        throw new WrongSecretError();
    }
    const key = await hkdfKey(bytes, fromB64(bundle.recovery_kdf.salt), RECOVERY_INFO);
    try {
        return await open(key, bundle.master_key_by_recovery);
    } catch {
        throw new WrongSecretError();
    }
}

export const unlock = unlockWithMaster;

/** New passphrase for the same keys. */
export const rewrapPassphrase = wrapWithPassphrase;
/** New recovery key for the same keys (the old one stops working once saved). */
export const rewrapRecovery = wrapWithRecovery;

// ------------------------------------------------------------------------------------------------
// Signatures and safety codes
// ------------------------------------------------------------------------------------------------

async function sign(keys: UnlockedKeys, text: string) {
    return toB64(await subtle.sign({ name: "Ed25519" }, keys.signingPrivate, utf8.encode(text)));
}

/** What a safety-code verification mark signs (same string on the server). */
export const verificationSigningInput = (organizationId: string, subjectUserId: string, subjectKeyId: string, fingerprintHex: string) =>
    `lq-e2ee-verify|v1|${organizationId}|${subjectUserId}|${subjectKeyId}|${fingerprintHex}`;

/** Sign "I compared safety codes with this person" over the fingerprint computed here from their public keys. */
export const signVerification = (keys: UnlockedKeys, input: string) => sign(keys, input);

export async function verify(signingPublicB64: string, text: string, signatureB64: string) {
    try {
        const key = await subtle.importKey("raw", fromB64(signingPublicB64), { name: "Ed25519" }, false, ["verify"]);
        return await subtle.verify({ name: "Ed25519" }, key, fromB64(signatureB64), utf8.encode(text));
    } catch {
        return false;
    }
}

/** SHA-256 over both public keys (hex) — computed here, never trusted from the server. */
export async function fingerprint(agreementPublic: string, signingPublic: string) {
    return toHex(await subtle.digest("SHA-256", concat(fromB64(agreementPublic), fromB64(signingPublic))));
}

/** Safety code shown to people: 6 groups of 5 digits from the fingerprint. */
export function safetyCode(hex: string) {
    const groups: string[] = [];
    for (let i = 0; i < 6; i++) groups.push((parseInt(hex.slice(i * 8, i * 8 + 8), 16) % 100000).toString().padStart(5, "0"));
    return groups.join(" ");
}

// ------------------------------------------------------------------------------------------------
// Conversation keys (epochs)
// ------------------------------------------------------------------------------------------------

export const newEpochKey = () => randomBytes(32);

const envelopeInfo = (channelId: string, epoch: number, recipientKeyId: string) => `lq-e2ee-epoch|v1|${channelId}|${epoch}|${recipientKeyId}`;
const envelopeSigning = (channelId: string, epoch: number, recipientKeyId: string, ephemeral: string, wrapped: string) =>
    `lq-e2ee-env|v1|${channelId}|${epoch}|${recipientKeyId}|${ephemeral}|${wrapped}`;

async function agreementSecret(privateKey: CryptoKey, publicB64: string) {
    const pub = await subtle.importKey("raw", fromB64(publicB64), { name: "X25519" }, false, []);
    return new Uint8Array(await subtle.deriveBits({ name: "X25519", public: pub } as unknown as EcdhKeyDeriveParams, privateKey, 256));
}

/** Seal an epoch key for one member key set. */
export async function sealEpochKey(p: { epochKey: Uint8Array; channelId: string; epoch: number; recipientKeyId: string; recipientPublic: string; signer: UnlockedKeys }) {
    const eph = (await subtle.generateKey({ name: "X25519" }, true, ["deriveBits"])) as CryptoKeyPair;
    const ephPublic = toB64(await subtle.exportKey("raw", eph.publicKey));
    const shared = await agreementSecret(eph.privateKey, p.recipientPublic);
    const kek = await hkdfKey(shared, concat(fromB64(ephPublic), fromB64(p.recipientPublic)), envelopeInfo(p.channelId, p.epoch, p.recipientKeyId));
    const sealed = await seal(kek, p.epochKey);
    const wrapped_key = toB64(concat(fromB64(sealed.iv), fromB64(sealed.ciphertext)));
    const signature = await sign(p.signer, envelopeSigning(p.channelId, p.epoch, p.recipientKeyId, ephPublic, wrapped_key));
    return { recipient_key_id: p.recipientKeyId, wrapped_key, ephemeral_public_key: ephPublic, signature };
}

export interface EnvelopeIn {
    epoch: number;
    recipient_key_id: string;
    wrapped_key: string;
    ephemeral_public_key: string;
    wrapper_signing_key: string;
    signature: string;
}

/** Open an epoch key sealed for me; the wrapper's signature must be valid. */
export async function openEpochKey(env: EnvelopeIn, channelId: string, me: UnlockedKeys) {
    const ok = await verify(env.wrapper_signing_key, envelopeSigning(channelId, env.epoch, env.recipient_key_id, env.ephemeral_public_key, env.wrapped_key), env.signature);
    if (!ok) throw new Error("envelope signature invalid");
    const shared = await agreementSecret(me.agreementPrivate, env.ephemeral_public_key);
    const kek = await hkdfKey(shared, concat(fromB64(env.ephemeral_public_key), fromB64(me.agreementPublic)), envelopeInfo(channelId, env.epoch, env.recipient_key_id));
    const raw = fromB64(env.wrapped_key);
    return open(kek, { iv: toB64(raw.slice(0, 12)), ciphertext: toB64(raw.slice(12)) });
}

// ------------------------------------------------------------------------------------------------
// Messages, drafts, files
// ------------------------------------------------------------------------------------------------

/** A file of an encrypted message: the stored document holds only ciphertext; this reference travels encrypted. */
export interface EncryptedFileRef {
    document_id: string;
    name: string;
    mime: string | null;
    size: number;
    kind: string;
    key: string;
    iv: string;
}

export interface MessagePayload {
    v: 1;
    body: string;
    attachments?: EncryptedFileRef[];
    /** 12 §24 — shared records (references only: readers open them with their own permissions). */
    records?: { entity_type: string; entity_id: string }[];
    /** Sender's Ed25519 signature over `messageSigningInput`. */
    sig: string;
}

/** Same as the API (moderation reports verify it there). */
export const messageSigningInput = (channelId: string, clientMessageId: string, body: string) => `lq-e2ee-msg|v1|${channelId}|${clientMessageId}|${body}`;

export interface MessageContext {
    organizationId: string;
    channelId: string;
    clientMessageId: string;
    epoch: number;
    senderKeyId: string;
}

const messageAad = (c: MessageContext) => `lq-e2ee-msg-aad|v1|${c.organizationId}|${c.channelId}|${c.clientMessageId}|${c.epoch}|${c.senderKeyId}`;

export async function encryptMessage(epochKey: Uint8Array, ctx: MessageContext, signer: UnlockedKeys, content: { body: string; attachments?: EncryptedFileRef[]; records?: MessagePayload["records"] }) {
    const sig = await sign(signer, messageSigningInput(ctx.channelId, ctx.clientMessageId, content.body));
    const payload: MessagePayload = { v: 1, body: content.body, ...(content.attachments?.length && { attachments: content.attachments }), ...(content.records?.length && { records: content.records }), sig };
    const sealed = await seal(await aesKey(epochKey), utf8.encode(JSON.stringify(payload)), messageAad(ctx));
    return { ciphertext: sealed.ciphertext, iv: sealed.iv, epoch: ctx.epoch, algorithm: E2EE_ALGORITHM, sender_key_id: ctx.senderKeyId };
}

export async function decryptMessage(epochKey: Uint8Array, ctx: MessageContext, sealed: Sealed): Promise<MessagePayload> {
    const pt = await open(await aesKey(epochKey), sealed, messageAad(ctx));
    return JSON.parse(utf8d.decode(pt)) as MessagePayload;
}

const draftAad = (organizationId: string, channelId: string, threadRootId: string | undefined, epoch: number) => `lq-e2ee-draft|v1|${organizationId}|${channelId}|${threadRootId ?? ""}|${epoch}`;

export async function encryptDraft(epochKey: Uint8Array, organizationId: string, channelId: string, threadRootId: string | undefined, epoch: number, body: string) {
    const sealed = await seal(await aesKey(epochKey), utf8.encode(body), draftAad(organizationId, channelId, threadRootId, epoch));
    return { ciphertext: sealed.ciphertext, iv: sealed.iv, epoch };
}

export async function decryptDraft(epochKey: Uint8Array, organizationId: string, channelId: string, threadRootId: string | undefined, sealed: Sealed & { epoch: number }) {
    return utf8d.decode(await open(await aesKey(epochKey), sealed, draftAad(organizationId, channelId, threadRootId, sealed.epoch)));
}

/** Encrypt a file with its own random key (the key goes into the message payload). */
export async function encryptFile(file: Blob) {
    const key = randomBytes(32);
    const sealed = await seal(await aesKey(key), new Uint8Array(await file.arrayBuffer()));
    return { blob: new Blob([fromB64(sealed.ciphertext)], { type: "application/octet-stream" }), key: toB64(key), iv: sealed.iv };
}

export async function decryptFile(cipher: ArrayBuffer, ref: Pick<EncryptedFileRef, "key" | "iv" | "mime">) {
    const pt = await open(await aesKey(fromB64(ref.key)), { iv: ref.iv, ciphertext: toB64(cipher) });
    return new Blob([pt as BlobPart], { type: ref.mime || "application/octet-stream" });
}

/** Whether this browser supports the curves we need (X25519 and Ed25519 in Web Crypto). */
export async function isSupported() {
    try {
        await subtle.generateKey({ name: "X25519" }, false, ["deriveBits"]);
        await subtle.generateKey({ name: "Ed25519" }, false, ["sign", "verify"]);
        return true;
    } catch {
        return false;
    }
}
