import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

/**
 * "Want to leave?" guard shared by Dialog and Sheet.
 *
 * A modal that contains a form (a modal that writes data) asks "Discard changes?" on an outside click, Escape or the X button
 * only when its values really changed: the values the user sees are compared with the values the modal had right before
 * the user's first edit. Opening and closing without edits, focusing fields, typing in a search box, or changing a value
 * and changing it back all close immediately. "Leave" closes the modal, "Keep editing" returns to the form.
 *
 * - Modals without a <form> (confirmations, pickers, read-only views, search) close immediately.
 *   Tag a form-less modal that writes data with `data-leave-guard`.
 * - Modals that autosave (they render <SaveStatus />) close without asking unless the last save failed.
 * - Pass `confirmClose={false}` on the content to opt out.
 * - Pass `dirty` (e.g. react-hook-form `formState.isDirty`) to replace the built-in comparison, for modals whose state is
 *   not visible in their fields (custom pickers that keep their value outside inputs).
 * - Custom controls that keep their value outside inputs expose it with `data-leave-guard-value` (date picker, multi picker).
 * - Mark fields that are not part of the data (filters, search) with `data-leave-guard-ignore`; search inputs are ignored already.
 */
type Dismiss = { defaultPrevented: boolean; preventDefault: () => void };

interface LeaveGuardOptions {
    enabled?: boolean;
    /** Explicit dirty flag; when set, it replaces the built-in comparison. */
    dirty?: boolean;
}

// A change that shows up within this window after a user's click or key press counts as the user's edit.
const USER_INTENT_WINDOW_MS = 1500;
const IGNORED = "[data-leave-guard-ignore], [cmdk-input], input[type=search], input[type=file], input[type=button], input[type=submit], input[type=reset]";

/** Everything the user can see as a value inside the modal, as one comparable string. */
function readValues(root: HTMLElement | null | undefined): string {
    if (!root) return "";
    const parts: string[] = [];
    root.querySelectorAll<HTMLElement>("input, textarea, select, img, [contenteditable=true], [data-leave-guard-value], [role=combobox], [role=checkbox], [role=switch], [role=radio], [aria-pressed]").forEach((el) => {
        if (el.closest(IGNORED)) return;
        const declared = el.getAttribute("data-leave-guard-value");
        if (declared !== null) parts.push(`d:${declared}`);
        else if (el instanceof HTMLImageElement) parts.push(`m:${el.getAttribute("src") ?? ""}`);
        else if (el instanceof HTMLInputElement) parts.push(el.type === "checkbox" || el.type === "radio" ? `c:${el.name}:${el.checked}` : `i:${el.name}:${el.value}`);
        else if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) parts.push(`v:${el.name}:${el.value}`);
        else if (el.isContentEditable) parts.push(`e:${el.innerHTML}`);
        // Comboboxes show the picked value as text; checkbox-like controls carry their state in aria attributes.
        else if (el.getAttribute("role") === "combobox") parts.push(`b:${el.textContent ?? ""}`);
        else parts.push(`s:${el.getAttribute("aria-checked") ?? el.getAttribute("aria-pressed") ?? el.getAttribute("data-state") ?? ""}`);
    });
    return parts.join("\u0000");
}

export function useLeaveGuard({ enabled = true, dirty: dirtyProp }: LeaveGuardOptions = {}) {
    const bypass = useRef(false);
    const closeRef = useRef<HTMLButtonElement>(null);
    const [asking, setAsking] = useState(false);

    // The X button lives inside the modal content, so its parent is the content element.
    const content = () => closeRef.current?.parentElement;
    const writesData = () => !!content()?.querySelector("form, [data-leave-guard]");

    // Values right before the user's first edit, retaken on each click / key press until the user edits something,
    // so values loaded after the modal opened (form.reset with fetched data) are part of the baseline.
    const baseline = useRef<string | null>(null);
    const edited = useRef(false);
    const lastIntent = useRef(0);
    const reset = () => {
        baseline.current = null;
        edited.current = false;
        lastIntent.current = 0;
    };
    // A value that changed within a moment of the user's click or key press is the user's edit (selects, switches and
    // pickers change their value without input events); values that arrive later (fetched data) only move the baseline.
    const checkUserChange = () => {
        if (!edited.current && baseline.current !== null && readValues(content()) !== baseline.current) edited.current = true;
    };
    const onIntent = (e: { isTrusted: boolean }) => {
        if (!e.isTrusted) return;
        lastIntent.current = Date.now();
        if (!edited.current) baseline.current = readValues(content());
        setTimeout(checkUserChange, 300);
        setTimeout(checkUserChange, USER_INTENT_WINDOW_MS);
    };
    const onEdit = (e: { isTrusted: boolean }) => {
        if (e.isTrusted) edited.current = true;
    };
    const isDirty = () => {
        if (dirtyProp !== undefined) return dirtyProp;
        if (Date.now() - lastIntent.current < USER_INTENT_WINDOW_MS) checkUserChange();
        // An autosaving modal (it shows <SaveStatus />) stores every edit itself; only a failed save is unsaved work.
        const autosave = content()?.querySelector("[data-autosave]");
        if (autosave) return autosave.getAttribute("data-autosave") === "error";
        return edited.current && baseline.current !== null && readValues(content()) !== baseline.current;
    };
    const blocked = () => enabled && !bypass.current && writesData() && isDirty();

    return {
        closeRef,
        /** Spread on the modal content: follows the user's edits so closing can compare values. */
        track: { onPointerDownCapture: onIntent, onKeyDownCapture: onIntent, onInputCapture: onEdit, onChangeCapture: onEdit },
        /** Wrap Radix `onPointerDownOutside` / `onEscapeKeyDown`: keeps the caller's handler, then asks before closing. */
        dismiss: <E extends Dismiss>(userHandler?: (e: E) => void) => (e: E) => {
            userHandler?.(e);
            if (e.defaultPrevented) return;
            // A click inside a dropdown, select, combobox or menu that is portaled out of the modal is not an outside click.
            const target = (e as unknown as { detail?: { originalEvent?: Event } }).detail?.originalEvent?.target;
            if (target instanceof Element && target.closest("[data-radix-popper-content-wrapper], [data-radix-select-content], [role=listbox], [role=menu], [cmdk-root]")) {
                e.preventDefault();
                return;
            }
            if (blocked()) {
                e.preventDefault();
                setAsking(true);
            }
        },
        /** `onClick` of the X button. */
        closeClick: (e: MouseEvent) => {
            if (blocked()) {
                e.preventDefault();
                setAsking(true);
            }
        },
        /** Render inside the modal content: starts every open of the modal clean (the guard outlives the open/close cycle). */
        lifecycle: <LeaveGuardLifecycle onClose={reset} />,
        confirm: (
            <AlertDialog open={asking} onOpenChange={setAsking}>
                <AlertDialogContent className="sm:max-w-md">
                    <AlertDialogHeader>
                        <AlertDialogTitle>Discard changes?</AlertDialogTitle>
                        <AlertDialogDescription>Anything you entered will be lost. Want to leave?</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Keep editing</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => {
                                // The click is synchronous; reset afterwards because this component outlives the open/close cycle.
                                bypass.current = true;
                                closeRef.current?.click();
                                bypass.current = false;
                            }}
                        >
                            Leave
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        ) as ReactNode,
    };
}

function LeaveGuardLifecycle({ onClose }: { onClose: () => void }) {
    const ref = useRef(onClose);
    ref.current = onClose;
    useEffect(() => () => ref.current(), []);
    return null;
}
