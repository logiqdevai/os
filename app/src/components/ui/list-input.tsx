import { useState, type KeyboardEvent } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface ListInputProps {
    value: string[];
    onChange: (value: string[]) => void;
    /** Placeholder of the "add" field. */
    placeholder?: string;
    /** Input type of the add / edit fields (e.g. "email"). */
    type?: React.HTMLInputTypeAttribute;
    /** Accessible name of one entry, e.g. "email address" (used in button labels). */
    itemLabel?: string;
    /** Cleans a typed value before it is checked and stored (default: trim). */
    normalize?: (raw: string) => string;
    /** Returns an error message for an invalid value, or null when it is fine. */
    validate?: (value: string) => string | null;
    /** Most entries allowed. */
    max?: number;
    /** Pasting text with these separators adds every part at once (e.g. /[\s,;]+/ for a pasted list of emails). */
    pasteSeparator?: RegExp;
    disabled?: boolean;
    autoFocus?: boolean;
    /** Shown when the list is empty. */
    emptyText?: string;
    "aria-invalid"?: boolean;
    className?: string;
}

const defaultNormalize = (raw: string) => raw.trim();

/**
 * Editable list of short text values (emails, domains, tags…): type a value and press Enter or Add; each entry can be
 * edited in place or removed. Duplicates and invalid values are rejected with an inline message. Presentational: the
 * caller owns the array (works as a react-hook-form controlled field).
 */
export function ListInput({
    value,
    onChange,
    placeholder,
    type = "text",
    itemLabel = "item",
    normalize = defaultNormalize,
    validate,
    max,
    pasteSeparator,
    disabled,
    autoFocus,
    emptyText,
    className,
    ...aria
}: ListInputProps) {
    const [draft, setDraft] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [editing, setEditing] = useState<{ index: number; text: string; error: string | null } | null>(null);
    const full = max !== undefined && value.length >= max;

    /** Error for `v` at `index` (null = new entry), or null when valid. */
    const check = (v: string, index: number | null): string | null => {
        if (!v) return `Enter a ${itemLabel}`;
        const invalid = validate?.(v);
        if (invalid) return invalid;
        if (value.some((x, i) => i !== index && x === v)) return `This ${itemLabel} is already in the list`;
        return null;
    };

    const add = () => {
        const v = normalize(draft);
        if (!v) return;
        if (full) return setError(`Add at most ${max}`);
        const problem = check(v, null);
        if (problem) return setError(problem);
        onChange([...value, v]);
        setDraft("");
        setError(null);
    };

    const addMany = (parts: string[]) => {
        const next = [...value];
        const rejected: string[] = [];
        for (const part of parts.map(normalize).filter(Boolean)) {
            if (next.includes(part)) continue;
            if ((max !== undefined && next.length >= max) || validate?.(part)) rejected.push(part);
            else next.push(part);
        }
        onChange(next);
        setDraft(rejected.join(", "));
        setError(rejected.length ? `${rejected.length === 1 ? "This value was" : "These values were"} not added` : null);
    };

    const saveEdit = () => {
        if (!editing) return;
        const v = normalize(editing.text);
        const problem = check(v, editing.index);
        if (problem) return setEditing({ ...editing, error: problem });
        onChange(value.map((x, i) => (i === editing.index ? v : x)));
        setEditing(null);
    };

    const onDraftKey = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter") {
            e.preventDefault();
            add();
        }
    };
    const onEditKey = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter") {
            e.preventDefault();
            saveEdit();
        } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation(); // keep a surrounding dialog open
            setEditing(null);
        }
    };

    return (
        <div className={cn("space-y-2", className)}>
            <div className="flex gap-2">
                <Input
                    type={type}
                    value={draft}
                    placeholder={placeholder}
                    disabled={disabled || full}
                    autoFocus={autoFocus}
                    aria-label={`Add ${itemLabel}`}
                    aria-invalid={!!error || aria["aria-invalid"]}
                    onChange={(e) => {
                        setDraft(e.target.value);
                        if (error) setError(null);
                    }}
                    onKeyDown={onDraftKey}
                    onBlur={() => draft.trim() && add()} // a typed but not yet added value is not lost when the form is submitted
                    onPaste={
                        pasteSeparator
                            ? (e) => {
                                  const text = e.clipboardData.getData("text");
                                  const parts = text.split(pasteSeparator).filter(Boolean);
                                  if (parts.length < 2) return;
                                  e.preventDefault();
                                  addMany(parts);
                              }
                            : undefined
                    }
                />
                <Button type="button" variant="outline" onClick={add} disabled={disabled || full || !draft.trim()}>
                    <Plus /> Add
                </Button>
            </div>
            {error && <p className="text-[13px] text-danger">{error}</p>}
            {value.length > 0 ? (
                <ul className="divide-y divide-border-soft rounded-lg border border-border bg-card" aria-label={`${itemLabel} list`}>
                    {value.map((item, index) =>
                        editing?.index === index ? (
                            <li key={`${item}-${index}`} className="space-y-1 px-2 py-1.5">
                                <div className="flex items-center gap-1.5">
                                    <Input
                                        type={type}
                                        value={editing.text}
                                        autoFocus
                                        aria-label={`Edit ${itemLabel}`}
                                        aria-invalid={!!editing.error}
                                        className="h-8"
                                        onChange={(e) => setEditing({ ...editing, text: e.target.value, error: null })}
                                        onKeyDown={onEditKey}
                                    />
                                    <Button type="button" size="icon-sm" variant="ghost" onClick={saveEdit} aria-label={`Save ${itemLabel}`}>
                                        <Check />
                                    </Button>
                                    <Button type="button" size="icon-sm" variant="ghost" onClick={() => setEditing(null)} aria-label="Cancel editing">
                                        <X />
                                    </Button>
                                </div>
                                {editing.error && <p className="px-1 text-[13px] text-danger">{editing.error}</p>}
                            </li>
                        ) : (
                            <li key={`${item}-${index}`} className="flex items-center gap-1.5 py-1 pl-3 pr-2">
                                <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">{item}</span>
                                <Button type="button" size="icon-sm" variant="ghost" disabled={disabled} onClick={() => setEditing({ index, text: item, error: null })} aria-label={`Edit ${item}`}>
                                    <Pencil />
                                </Button>
                                <Button
                                    type="button"
                                    size="icon-sm"
                                    variant="ghost"
                                    disabled={disabled}
                                    className="text-muted-foreground hover:text-danger"
                                    onClick={() => {
                                        onChange(value.filter((_, i) => i !== index));
                                        if (editing && editing.index > index) setEditing({ ...editing, index: editing.index - 1 });
                                    }}
                                    aria-label={`Remove ${item}`}
                                >
                                    <Trash2 />
                                </Button>
                            </li>
                        )
                    )}
                </ul>
            ) : (
                emptyText && <p className="text-[13px] text-muted-foreground">{emptyText}</p>
            )}
        </div>
    );
}
