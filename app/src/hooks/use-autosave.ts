import { useCallback, useEffect, useRef, useState } from "react";
import type { FieldValues, UseFormReturn } from "react-hook-form";
import { getApiErrorMessage } from "@/lib/api-error";

export type AutosaveStatus = "idle" | "pending" | "saving" | "saved" | "error";

export interface AutosaveState {
    status: AutosaveStatus;
    /** Message of the last failed save (shown by <SaveStatus />). */
    error: string | null;
    /** Save the latest value now (e.g. on blur or before navigating). */
    flush: () => void;
    /** Retry the last failed save. */
    retry: () => void;
    /** Save the latest value now and resolve once it is stored (true) or the save failed (false) — e.g. a "Done" button. */
    flushNow: () => Promise<boolean>;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/**
 * Detached copy for the baseline: react-hook-form's `watch()` shares nested objects/arrays with its live values and
 * mutates them in place, so a stored reference would silently follow later edits and they would never be saved.
 */
const snapshot = <T,>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));

/**
 * Linear-style autosave: every change is saved after `delay` ms of quiet, one request at a time; edits made while a
 * save is running are saved right after it. Nothing to click, no success toast — show <SaveStatus state={…} /> instead.
 * Pending edits are flushed on unmount and the browser warns before closing the tab while a save is outstanding.
 *
 *   const save = useUpdateThing();
 *   const autosave = useAutosave({ value: draft, save: (v) => save.mutateAsync({ id, ...v }) });
 */
/**
 * `enabled: false` (data loading, form untouched…) makes the current value the baseline, so nothing is re-saved when
 * autosave turns on. `blocked: true` (value currently invalid) only holds the save back: the edit stays unsaved and is
 * sent as soon as the value is unblocked.
 */
export function useAutosave<T>({ value, save, delay = 700, enabled = true, blocked = false }: { value: T; save: (value: T) => Promise<unknown>; delay?: number; enabled?: boolean; blocked?: boolean }): AutosaveState {
    const [status, setStatus] = useState<AutosaveStatus>("idle");
    const [error, setError] = useState<string | null>(null);
    const saved = useRef<T>(snapshot(value)); // detached copy of the last value the server has (or the initial value)
    const latest = useRef<T>(value);
    const running = useRef(false);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const saveRef = useRef(save);
    saveRef.current = save;
    const failed = useRef(false);
    const blockedRef = useRef(blocked);
    blockedRef.current = blocked;
    latest.current = value;

    const run = useCallback(async () => {
        if (timer.current) { clearTimeout(timer.current); timer.current = null; }
        if (running.current || blockedRef.current || same(latest.current, saved.current)) return;
        running.current = true;
        const sending = latest.current;
        const sent = snapshot(sending);
        setStatus("saving");
        try {
            await saveRef.current(sending);
            saved.current = sent;
            setError(null);
            failed.current = false;
            running.current = false;
            if (!same(latest.current, saved.current)) { setStatus("pending"); void run(); }
            else setStatus("saved");
        } catch (e) {
            running.current = false;
            failed.current = true;
            setError(getApiErrorMessage(e));
            setStatus("error");
        }
    }, []);

    useEffect(() => {
        // While disabled (data still loading, form untouched, invalid…) the current value is the baseline, so turning
        // autosave on never re-saves what the server already has.
        if (same(value, saved.current)) {
            // Back to what the server has (e.g. the user reverted a refused change): nothing to save, clear the error.
            if (failed.current && !running.current) { failed.current = false; setError(null); setStatus("idle"); }
            if (timer.current) { clearTimeout(timer.current); timer.current = null; }
            if (!running.current) setStatus((st) => (st === "pending" ? "idle" : st));
            return;
        }
        if (!enabled) { if (!running.current && !failed.current) saved.current = snapshot(value); return; } // a failed save keeps its Retry
        if (blocked) { if (timer.current) { clearTimeout(timer.current); timer.current = null; } setStatus((s) => (s === "saving" || s === "error" ? s : "pending")); return; }
        setStatus((s) => (s === "saving" ? s : "pending"));
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => void run(), delay);
        return () => { if (timer.current) clearTimeout(timer.current); };
    }, [value, enabled, blocked, delay, run]);

    // Flush on unmount so closing a panel never loses the last keystrokes.
    useEffect(() => () => { if (!same(latest.current, saved.current) && !running.current && !blockedRef.current) void saveRef.current(latest.current).catch(() => undefined); }, []);

    useEffect(() => {
        const warn = (e: BeforeUnloadEvent) => {
            if (!same(latest.current, saved.current)) { e.preventDefault(); e.returnValue = ""; }
        };
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, []);

    const flushNow = useCallback(async () => {
        await run();
        while (running.current) await new Promise((r) => setTimeout(r, 50));
        return !failed.current && same(latest.current, saved.current);
    }, [run]);

    return { status, error, flush: () => void run(), retry: () => void run(), flushNow };
}

/**
 * Autosave for a react-hook-form settings form: valid changes are saved automatically (invalid fields keep their
 * inline errors and are not sent). `toPayload` maps form values to the API body.
 */
export function useFormAutosave<F extends FieldValues>(form: UseFormReturn<F>, save: (values: F) => Promise<unknown>, { delay = 800, enabled = true }: { delay?: number; enabled?: boolean } = {}) {
    const values = form.watch();
    const [valid, setValid] = useState(true);
    useEffect(() => {
        if (!enabled || !form.formState.isDirty) return;
        void form.trigger().then(setValid);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [JSON.stringify(values), enabled]);
    // Invalid values are held back (not made the baseline): the edit that makes the form valid again is still saved.
    return useAutosave({ value: values, enabled: enabled && form.formState.isDirty, blocked: !valid, delay, save: (v) => save(v as F) });
}
