import type { UnlockedKeys } from "./crypto";

/**
 * 12 §56 — unlocked keys on this device. Private keys are stored as non-extractable CryptoKey objects in IndexedDB (the
 * browser keeps them; scripts cannot read their bytes), one record per organization and person. Signing out clears them.
 */
const DB = "lq-e2ee";
const STORE = "keys";

function db(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const conn = await db();
    try {
        return await new Promise<T>((resolve, reject) => {
            const req = fn(conn.transaction(STORE, mode).objectStore(STORE));
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    } finally {
        conn.close();
    }
}

export const keyScope = (organizationId: string, userId: string) => `${organizationId}:${userId}`;

export async function loadUnlockedKeys(scope: string): Promise<UnlockedKeys | null> {
    try {
        return ((await run("readonly", (s) => s.get(scope))) as UnlockedKeys | undefined) ?? null;
    } catch {
        return null;
    }
}

export const saveUnlockedKeys = (scope: string, keys: UnlockedKeys) => run("readwrite", (s) => s.put(keys, scope));

export const forgetUnlockedKeys = (scope: string) => run("readwrite", (s) => s.delete(scope));

/** Sign-out: forget every unlocked key on this device. */
export async function clearAllUnlockedKeys() {
    try {
        await run("readwrite", (s) => s.clear());
    } catch {
        // IndexedDB unavailable (private mode): nothing was stored.
    }
}
