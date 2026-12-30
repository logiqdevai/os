import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { useSessionData } from "@/features/session/hooks/use-session";
import { useRealtimeEvent } from "@/hooks/use-realtime";
import * as service from "@/features/messaging/services/messaging.services";
import { encryptionKeys, useKeyVerifications, useMyEncryptionKeys } from "@/features/messaging/hooks/use-encryption";
import type { ChannelEncryptionState, EncryptedContent, EnvelopeOut, KeyVerification, Message, MyEncryptionKeys, RecordShare } from "@/features/messaging/interfaces/messaging.interfaces";
import { SHAREABLE_RECORD_TYPES } from "@/features/messaging/interfaces/messaging.interfaces";
import * as e2ee from "@/lib/e2ee/crypto";
import { forgetUnlockedKeys, keyScope, loadUnlockedKeys, saveUnlockedKeys } from "@/lib/e2ee/key-store";

/**
 * 12 §56 End-to-end encryption in the browser. Holds my unlocked keys (IndexedDB, non-extractable), opens conversation
 * keys from my envelopes, starts or rotates a conversation key before sending, shares keys with members who still need
 * them, and decrypts / verifies messages. The server only ever sees ciphertext, public keys and wrapped keys.
 */

export type E2EEStatus = "loading" | "unsupported" | "not_set_up" | "locked" | "ready";
export type E2EEDialog = "setup" | "unlock" | "reset" | null;

const SHAREABLE = new Set<string>(SHAREABLE_RECORD_TYPES);
/** Records from a decrypted payload: only known types and well-formed ids (the payload comes from another browser). */
const sharedRecords = (records: e2ee.MessagePayload["records"]): RecordShare[] =>
    (records ?? []).filter((r) => SHAREABLE.has(r?.entity_type) && /^[0-9a-f-]{36}$/i.test(r?.entity_id ?? "")).slice(0, 10) as RecordShare[];

/** I hold no key for this epoch (joined later without shared history, or a member still has to share it). */
export class NoEpochKeyError extends Error {
    constructor() {
        super("no key for this part of the conversation");
    }
}

export interface DecryptedMessage {
    body: string;
    attachments: e2ee.EncryptedFileRef[];
    /** 12 §24 — records shared in the message. */
    records: RecordShare[];
    /** The sender's signature checks out against their published key. */
    verified: boolean;
    /** The sender's signature (shared with moderators when the message is reported). */
    sig: string;
}

interface E2EEValue {
    status: E2EEStatus;
    bundle: MyEncryptionKeys["key"];
    policy: MyEncryptionKeys["policy"] | undefined;
    canUse: boolean;
    lastRevoked: MyEncryptionKeys["last_revoked"];
    /** Changes whenever keys arrive or rotate: decrypt hooks retry. */
    version: number;
    dialog: E2EEDialog;
    openDialog: (d?: E2EEDialog) => void;
    closeDialog: () => void;
    setup: (passphrase: string) => Promise<string>;
    unlock: (passphrase: string) => Promise<void>;
    recover: (recoveryKey: string, newPassphrase: string) => Promise<void>;
    reset: (passphrase: string) => Promise<string>;
    changePassphrase: (current: string, next: string) => Promise<void>;
    newRecoveryKey: (passphrase: string) => Promise<string>;
    lock: () => Promise<void>;
    /** Share keys with members who need them (and refresh the state); returns the state. */
    syncChannel: (channelId: string) => Promise<ChannelEncryptionState | null>;
    /** Encrypt a message (starts or rotates the conversation key first when due). */
    encryptMessage: (channelId: string, clientMessageId: string, content: { body: string; attachments?: e2ee.EncryptedFileRef[]; records?: RecordShare[] }) => Promise<EncryptedContent>;
    encryptDraft: (channelId: string, threadRootId: string | undefined, body: string) => Promise<{ ciphertext: string; iv: string; epoch: number } | null>;
    decryptDraft: (channelId: string, threadRootId: string | undefined, sealed: { ciphertext: string; iv: string; epoch: number }) => Promise<string | null>;
    decrypt: (m: Message) => Promise<DecryptedMessage>;
    /** My verification mark for a person — only marks whose signature checks out with my own key. */
    verificationOf: (userId: string) => KeyVerification | undefined;
    /** "I compared safety codes": signs the fingerprint computed here from their public keys. Needs unlocked keys. */
    verifyPerson: (userId: string, key: PersonKey) => Promise<void>;
    unverifyPerson: (userId: string) => Promise<void>;
}

/** A person's current public key, as a conversation's key state gives it. */
export interface PersonKey {
    key_id: string;
    public_agreement_key: string;
    public_signing_key: string;
}

/** Trust in a person's current key: compared (verified), compared before but the key changed since, or never compared. */
export type KeyTrust = "verified" | "changed" | "unverified";

/** Compares a verification mark with the fingerprint computed locally from the person's current public keys. */
export function keyTrust(mark: KeyVerification | undefined, key: PersonKey | null, fingerprintHex: string | null): KeyTrust {
    if (!mark) return "unverified";
    if (!key || !fingerprintHex) return "changed";
    return mark.subject_key_id === key.key_id && mark.fingerprint === fingerprintHex ? "verified" : "changed";
}

const E2EEContext = createContext<E2EEValue | null>(null);

const isConflict = (e: unknown) => isAxiosError(e) && e.response?.status === 409;

export function E2EEProvider({ children }: { children: ReactNode }) {
    const qc = useQueryClient();
    const session = useSessionData();
    const orgId = session?.active_organization?.id;
    const userId = session?.user?.id;
    const scope = orgId && userId ? keyScope(orgId, userId) : null;
    const mine = useMyEncryptionKeys(!!scope);
    const bundle = mine.data?.key ?? null;
    const [supported, setSupported] = useState<boolean | null>(null);
    const [keys, setKeys] = useState<e2ee.UnlockedKeys | null>(null);
    const [loadedFor, setLoadedFor] = useState<string | null>(null);
    const [version, setVersion] = useState(0);
    const [dialog, setDialog] = useState<E2EEDialog>(null);
    const epochCache = useRef(new Map<string, Promise<Uint8Array>>());
    const signingKeys = useRef(new Map<string, Promise<string | null>>());
    const decrypted = useRef(new Map<string, Promise<DecryptedMessage>>());

    useEffect(() => {
        void e2ee.isSupported().then(setSupported);
    }, []);

    // Unlocked keys on this device: only if they belong to my current key set.
    useEffect(() => {
        if (!scope || mine.isPending) return;
        let alive = true;
        void (async () => {
            const stored = await loadUnlockedKeys(scope);
            if (!alive) return;
            if (stored && bundle && stored.keyId === bundle.id) setKeys(stored);
            else {
                if (stored) await forgetUnlockedKeys(scope);
                setKeys(null);
            }
            setLoadedFor(`${scope}:${bundle?.id ?? "none"}`);
        })();
        return () => { alive = false; };
    }, [scope, bundle, mine.isPending]);

    // New keys: forget everything opened with the previous ones.
    useEffect(() => {
        epochCache.current.clear();
        decrypted.current.clear();
        setVersion((v) => v + 1);
    }, [keys]);

    const status: E2EEStatus = supported === false
        ? "unsupported"
        : !scope || supported === null || mine.isPending || loadedFor !== `${scope}:${bundle?.id ?? "none"}`
            ? "loading"
            : !bundle ? "not_set_up" : !keys ? "locked" : "ready";

    const remember = useCallback(async (k: e2ee.UnlockedKeys) => {
        if (scope) await saveUnlockedKeys(scope, k);
        setKeys(k);
    }, [scope]);

    const refreshMine = useCallback(async (next?: MyEncryptionKeys) => {
        if (next) qc.setQueryData(encryptionKeys.mine, next);
        else await qc.invalidateQueries({ queryKey: encryptionKeys.mine });
        // A reset drops my verification marks (they were signed by the old key).
        void qc.invalidateQueries({ queryKey: encryptionKeys.verifications });
        return next;
    }, [qc]);

    // ------------------------------------------------------------------ my keys

    const setup = useCallback(async (passphrase: string) => {
        const { body, recoveryKey, master } = await e2ee.createKeySet(passphrase);
        const res = await service.registerEncryptionKeys(body);
        if (!res.key) throw new Error("Keys were not saved");
        const unlocked = await e2ee.unlock({ ...res.key }, master);
        if (scope) await saveUnlockedKeys(scope, unlocked);
        setKeys(unlocked);
        setLoadedFor(scope ? `${scope}:${res.key.id}` : null);
        await refreshMine(res);
        await qc.invalidateQueries({ queryKey: encryptionKeys.root });
        return recoveryKey;
    }, [qc, refreshMine, scope]);

    const unlock = useCallback(async (passphrase: string) => {
        if (!bundle) throw new Error("Set up encryption first");
        const master = await e2ee.masterFromPassphrase(bundle, passphrase);
        await remember(await e2ee.unlock(bundle, master));
    }, [bundle, remember]);

    const recover = useCallback(async (recoveryKey: string, newPassphrase: string) => {
        if (!bundle) throw new Error("Set up encryption first");
        const master = await e2ee.masterFromRecovery(bundle, recoveryKey);
        const unlocked = await e2ee.unlock(bundle, master);
        await refreshMine(await service.rewrapEncryptionKeys(await e2ee.rewrapPassphrase(master, newPassphrase)));
        await service.reportRecoveryUsed().catch(() => undefined);
        await remember(unlocked);
    }, [bundle, refreshMine, remember]);

    const changePassphrase = useCallback(async (current: string, next: string) => {
        if (!bundle) throw new Error("Set up encryption first");
        const master = await e2ee.masterFromPassphrase(bundle, current);
        await refreshMine(await service.rewrapEncryptionKeys(await e2ee.rewrapPassphrase(master, next)));
    }, [bundle, refreshMine]);

    const newRecoveryKey = useCallback(async (passphrase: string) => {
        if (!bundle) throw new Error("Set up encryption first");
        const master = await e2ee.masterFromPassphrase(bundle, passphrase);
        const { recoveryKey, wrapped } = await e2ee.rewrapRecovery(master);
        await refreshMine(await service.rewrapEncryptionKeys(wrapped));
        return recoveryKey;
    }, [bundle, refreshMine]);

    const lock = useCallback(async () => {
        if (scope) await forgetUnlockedKeys(scope);
        setKeys(null);
    }, [scope]);

    // ------------------------------------------------------------------ conversation keys

    const fetchState = useCallback(
        (channelId: string) => qc.fetchQuery({ queryKey: encryptionKeys.channel(channelId), queryFn: () => service.getChannelEncryption(channelId), staleTime: 0 }),
        [qc],
    );

    const openFrom = useCallback(async (state: ChannelEncryptionState | undefined, channelId: string, epoch: number) => {
        if (!keys || !state) return null;
        const env = state.my_envelopes.find((e) => e.epoch === epoch && e.recipient_key_id === keys.keyId);
        return env ? e2ee.openEpochKey(env, channelId, keys) : null;
    }, [keys]);

    const epochKey = useCallback((channelId: string, epoch: number) => {
        const id = `${channelId}:${epoch}`;
        const cached = epochCache.current.get(id);
        if (cached) return cached;
        const p = (async () => {
            let key = await openFrom(qc.getQueryData<ChannelEncryptionState>(encryptionKeys.channel(channelId)), channelId, epoch);
            if (!key) key = await openFrom(await fetchState(channelId), channelId, epoch);
            if (!key) throw new NoEpochKeyError();
            return key;
        })();
        epochCache.current.set(id, p);
        p.catch(() => epochCache.current.delete(id));
        return p;
    }, [fetchState, openFrom, qc]);

    /** Seal the epochs I hold for members who still need them. */
    const share = useCallback(async (channelId: string, state: ChannelEncryptionState) => {
        if (!keys || !state.can_use) return 0;
        const envelopes: (EnvelopeOut & { epoch: number })[] = [];
        for (const p of state.pending) {
            if (p.recipient_key_id === keys.keyId) continue;
            for (const epoch of p.epochs) {
                const key = await epochKey(channelId, epoch).catch(() => null);
                if (!key) continue;
                envelopes.push({ epoch, ...(await e2ee.sealEpochKey({ epochKey: key, channelId, epoch, recipientKeyId: p.recipient_key_id, recipientPublic: p.public_agreement_key, signer: keys })) });
            }
        }
        if (!envelopes.length) return 0;
        const res = await service.addKeyEnvelopes({ channelId, envelopes });
        return res.added;
    }, [epochKey, keys]);

    const syncing = useRef(new Map<string, Promise<ChannelEncryptionState | null>>());
    const syncChannel = useCallback((channelId: string) => {
        const running = syncing.current.get(channelId);
        if (running) return running;
        const p = (async () => {
            let state = await fetchState(channelId);
            if (keys && state.pending.length && (await share(channelId, state).catch(() => 0))) state = await fetchState(channelId);
            return state;
        })().finally(() => syncing.current.delete(channelId));
        syncing.current.set(channelId, p);
        return p;
    }, [fetchState, keys, share]);

    /** The key to send with: the current epoch, after starting it (first encrypted message) or rotating it (someone left). */
    const sendKey = useCallback(async (channelId: string): Promise<{ epoch: number; key: Uint8Array }> => {
        if (!keys) throw new Error("Unlock encryption first");
        for (let attempt = 0; attempt < 3; attempt++) {
            const state = (await syncChannel(channelId))!;
            if (state.has_external_members) throw new Error("Guests and external people cannot take part in encrypted conversations yet");
            if (state.current_key_epoch && !state.rotation_required) {
                try {
                    return { epoch: state.current_key_epoch, key: await epochKey(channelId, state.current_key_epoch) };
                } catch {
                    throw new Error("You don't have the conversation key yet. Another member's app shares it with you the next time they open this conversation.");
                }
            }
            const epoch = state.current_key_epoch + 1;
            const key = e2ee.newEpochKey();
            const envelopes = await Promise.all(
                state.members.filter((m) => !m.external && m.key).map((m) =>
                    e2ee.sealEpochKey({ epochKey: key, channelId, epoch, recipientKeyId: m.key!.key_id, recipientPublic: m.key!.public_agreement_key, signer: keys })),
            );
            try {
                const next = await service.createKeyEpoch({ channelId, epoch, envelopes });
                qc.setQueryData(encryptionKeys.channel(channelId), next);
                epochCache.current.set(`${channelId}:${epoch}`, Promise.resolve(key));
                return { epoch, key };
            } catch (e) {
                if (!isConflict(e) && !(isAxiosError(e) && e.response?.status === 400 && (e.response.data as { code?: string })?.code === "key_envelopes_mismatch")) throw e;
                // Someone else rotated first, or the members changed meanwhile: read the state again.
            }
        }
        throw new Error("The conversation key keeps changing. Try again in a moment.");
    }, [epochKey, keys, qc, syncChannel]);

    const encryptMessage = useCallback(async (channelId: string, clientMessageId: string, content: { body: string; attachments?: e2ee.EncryptedFileRef[]; records?: RecordShare[] }) => {
        if (!keys || !orgId) throw new Error("Unlock encryption first");
        const { epoch, key } = await sendKey(channelId);
        return e2ee.encryptMessage(key, { organizationId: orgId, channelId, clientMessageId, epoch, senderKeyId: keys.keyId }, keys, content);
    }, [keys, orgId, sendKey]);

    const encryptDraft = useCallback(async (channelId: string, threadRootId: string | undefined, body: string) => {
        if (!keys || !orgId) return null;
        const state = qc.getQueryData<ChannelEncryptionState>(encryptionKeys.channel(channelId)) ?? (await fetchState(channelId));
        if (!state.current_key_epoch) return null;
        const key = await epochKey(channelId, state.current_key_epoch).catch(() => null);
        return key ? e2ee.encryptDraft(key, orgId, channelId, threadRootId, state.current_key_epoch, body) : null;
    }, [epochKey, fetchState, keys, orgId, qc]);

    const decryptDraft = useCallback(async (channelId: string, threadRootId: string | undefined, sealed: { ciphertext: string; iv: string; epoch: number }) => {
        if (!keys || !orgId) return null;
        try {
            return await e2ee.decryptDraft(await epochKey(channelId, sealed.epoch), orgId, channelId, threadRootId, sealed);
        } catch {
            return null;
        }
    }, [epochKey, keys, orgId]);

    const signingKeyOf = useCallback((keyId: string) => {
        const cached = signingKeys.current.get(keyId);
        if (cached) return cached;
        const p = service.getPublicKeys({ key_ids: [keyId] }).then((r) => r.data.find((k) => k.id === keyId)?.public_signing_key ?? null);
        signingKeys.current.set(keyId, p);
        p.catch(() => signingKeys.current.delete(keyId));
        return p;
    }, []);

    const decrypt = useCallback((m: Message) => {
        const enc = m.encrypted;
        if (!enc || !keys || !orgId || !m.client_message_id) return Promise.reject(new Error("not decryptable"));
        const id = `${m.id}:${enc.iv}`;
        const cached = decrypted.current.get(id);
        if (cached) return cached;
        const p = (async () => {
            const key = await epochKey(m.channel_id, enc.epoch);
            const payload = await e2ee.decryptMessage(key, { organizationId: orgId, channelId: m.channel_id, clientMessageId: m.client_message_id!, epoch: enc.epoch, senderKeyId: enc.sender_key_id }, enc);
            const signing = await signingKeyOf(enc.sender_key_id).catch(() => null);
            const verified = !!signing && (await e2ee.verify(signing, e2ee.messageSigningInput(m.channel_id, m.client_message_id!, payload.body), payload.sig));
            return { body: payload.body, attachments: payload.attachments ?? [], records: sharedRecords(payload.records), verified, sig: payload.sig };
        })();
        decrypted.current.set(id, p);
        p.catch(() => decrypted.current.delete(id));
        return p;
    }, [epochKey, keys, orgId, signingKeyOf]);

    // Safety-code verification marks: kept only when signed by my current key (the server cannot forge or move them).
    const verifications = useKeyVerifications(!!bundle);
    const [marks, setMarks] = useState<Map<string, KeyVerification>>(new Map());
    useEffect(() => {
        const rows = verifications.data?.data;
        if (!rows || !bundle || !orgId) return setMarks(new Map());
        let alive = true;
        void (async () => {
            const ok = new Map<string, KeyVerification>();
            for (const r of rows) {
                if (r.verifier_key_id !== bundle.id) continue;
                const input = e2ee.verificationSigningInput(orgId, r.subject_user_id, r.subject_key_id, r.fingerprint);
                if (await e2ee.verify(bundle.public_signing_key, input, r.signature)) ok.set(r.subject_user_id, r);
            }
            if (alive) setMarks(ok);
        })();
        return () => { alive = false; };
    }, [verifications.data, bundle, orgId]);
    const verificationOf = useCallback((userId: string) => marks.get(userId), [marks]);
    const verifyPerson = useCallback(async (userId: string, key: PersonKey) => {
        if (!keys || !orgId) throw new Error("Unlock encryption first");
        const fp = await e2ee.fingerprint(key.public_agreement_key, key.public_signing_key);
        const signature = await e2ee.signVerification(keys, e2ee.verificationSigningInput(orgId, userId, key.key_id, fp));
        const res = await service.verifyKey({ userId, key_id: key.key_id, fingerprint: fp, verifier_key_id: keys.keyId, signature });
        qc.setQueryData(encryptionKeys.verifications, res);
    }, [keys, orgId, qc]);
    const unverifyPerson = useCallback(async (userId: string) => {
        qc.setQueryData(encryptionKeys.verifications, await service.unverifyKey(userId));
    }, [qc]);

    // Keys arrived or rotated, members changed: refresh the state, share what others need, retry decrypting.
    const onUpdated = useCallback(({ channel_id }: { channel_id: string }) => {
        if (!qc.getQueryData(encryptionKeys.channel(channel_id))) return;
        void syncChannel(channel_id).then(() => setVersion((v) => v + 1)).catch(() => undefined);
    }, [qc, syncChannel]);
    useRealtimeEvent("messaging.encryption.updated", onUpdated);
    useRealtimeEvent("messaging.member.updated", onUpdated);

    const value = useMemo<E2EEValue>(() => ({
        status,
        bundle,
        policy: mine.data?.policy,
        canUse: !!mine.data?.can_use,
        lastRevoked: mine.data?.last_revoked ?? null,
        version,
        dialog,
        openDialog: (d) => setDialog(d ?? (status === "not_set_up" ? "setup" : "unlock")),
        closeDialog: () => setDialog(null),
        setup,
        unlock,
        recover,
        reset: setup,
        changePassphrase,
        newRecoveryKey,
        lock,
        syncChannel,
        encryptMessage,
        encryptDraft,
        decryptDraft,
        decrypt,
        verificationOf,
        verifyPerson,
        unverifyPerson,
    }), [status, bundle, mine.data, version, dialog, setup, unlock, recover, changePassphrase, newRecoveryKey, lock, syncChannel, encryptMessage, encryptDraft, decryptDraft, decrypt, verificationOf, verifyPerson, unverifyPerson]);

    return <E2EEContext.Provider value={value}>{children}</E2EEContext.Provider>;
}

export function useE2EE() {
    const ctx = useContext(E2EEContext);
    if (!ctx) throw new Error("useE2EE must be used inside E2EEProvider");
    return ctx;
}

export type DecryptState =
    | { status: "plain" }
    | { status: "pending" }
    | { status: "ok"; body: string; attachments: e2ee.EncryptedFileRef[]; records: RecordShare[]; verified: boolean; sig?: string }
    | { status: "locked" | "not_set_up" | "no_key" | "error" | "unsupported" };

/** Decrypt one message for display (cached per message and ciphertext; retried when keys arrive). */
export function useDecryptedMessage(m: Message): DecryptState {
    const { status, decrypt, version } = useE2EE();
    const [state, setState] = useState<DecryptState>({ status: "pending" });
    const local = m.local_plain;
    const enc = m.is_encrypted && !m.deleted_at ? m.encrypted : null;
    useEffect(() => {
        if (local || !enc) return;
        if (status === "loading") return setState({ status: "pending" });
        if (status !== "ready") return setState({ status: status === "locked" ? "locked" : status === "unsupported" ? "unsupported" : "not_set_up" });
        let alive = true;
        decrypt(m)
            .then((r) => alive && setState({ status: "ok", ...r }))
            .catch((e) => alive && setState({ status: e instanceof NoEpochKeyError ? "no_key" : "error" }));
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [m.id, enc?.iv, enc?.ciphertext, status, version, local]);
    if (!m.is_encrypted) return { status: "plain" };
    if (local) return { status: "ok", body: local.body, attachments: [], records: local.records ?? [], verified: true };
    return state;
}
