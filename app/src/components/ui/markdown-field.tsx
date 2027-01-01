import { useEffect, useState } from "react";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { Markdown } from "@/components/ui/markdown";
import { SaveStatus } from "@/components/ui/save-status";
import { useAutosave } from "@/hooks/use-autosave";
import { cn } from "@/lib/utils";

/**
 * Linear-style Markdown field (descriptions, notes): rendered Markdown; click to edit in the shared `RichTextEditor`
 * (floating formatting toolbar on selection, Markdown and keyboard shortcuts); every change autosaves after a short
 * pause; blur or Esc closes the editor (after saving). No Save / Cancel buttons and no success toast.
 * `onSave` must return a promise (e.g. `mutateAsync`) so a refused save shows "Couldn't save · Retry".
 */
export function MarkdownField({
    value, onSave, canEdit = true, placeholder = "Add a description…", rows = 8, className, "aria-label": ariaLabel = "Description", toolbar = false,
}: {
    value: string | null | undefined; onSave: (next: string) => Promise<unknown>; canEdit?: boolean; placeholder?: string; rows?: number;
    className?: string; "aria-label"?: string;
    /** Edit in the full editor with its fixed formatting toolbar (as when the text was written, e.g. notes) instead of the bare inline one. */
    toolbar?: boolean;
}) {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(value ?? "");
    useEffect(() => { if (!editing) setDraft(value ?? ""); }, [value, editing]);
    const autosave = useAutosave({ value: draft, save: onSave, enabled: editing, delay: 900 });

    const close = () => { autosave.flush(); setEditing(false); };

    if (editing) {
        return (
            <div className={cn("space-y-1", className)} onKeyDown={(e) => { if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); close(); } }}>
                <div className={cn(!toolbar && "-mx-2 rounded-md px-2 py-1 ring-1 ring-border")} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null) && !(e.relatedTarget as HTMLElement | null)?.closest("[data-radix-popper-content-wrapper]")) close(); }}>
                    <RichTextEditor bare={!toolbar} autoFocus value={draft} onChange={setDraft} rows={rows} placeholder={placeholder} aria-label={ariaLabel} />
                </div>
                <div className="flex min-h-4 items-center justify-between text-xs text-muted-foreground">
                    <span>{toolbar ? "Saves automatically · Esc to close" : "Select text to format · saves automatically · Esc to close"}</span>
                    <SaveStatus state={autosave} />
                </div>
            </div>
        );
    }
    return (
        <div className={className}>
            {value ? (
                <div
                    className={cn("rounded-md text-[13px] leading-relaxed text-body", canEdit && "-mx-2 cursor-text px-2 py-1 hover:bg-accent/40")}
                    onClick={(e) => canEdit && !(e.target as HTMLElement).closest("a") && setEditing(true)}
                >
                    <Markdown source={value} />
                </div>
            ) : canEdit ? (
                <button type="button" className="text-[13px] text-muted-foreground hover:text-foreground" onClick={() => setEditing(true)}>{placeholder}</button>
            ) : null}
            {autosave.status === "error" && <SaveStatus state={autosave} />}
        </div>
    );
}
