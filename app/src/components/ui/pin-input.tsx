import * as React from "react";
import { cn } from "@/lib/utils";

interface PinInputProps {
    /** Number of boxes. */
    length?: number;
    value: string;
    onChange: (value: string) => void;
    /** Called once each time the last box is filled (typing, paste or one-time-code autofill). */
    onComplete?: (value: string) => void;
    autoFocus?: boolean;
    disabled?: boolean;
    invalid?: boolean;
    id?: string;
    className?: string;
    "aria-label"?: string;
    "aria-describedby"?: string;
}

/**
 * One box per digit. A single real input sits over the boxes, so typing, backspace, paste and the browser's
 * one-time-code autofill all behave like a normal field; the boxes only draw its value.
 */
export function PinInput({ length = 6, value, onChange, onComplete, autoFocus, disabled, invalid, id, className, ...aria }: PinInputProps) {
    const ref = React.useRef<HTMLInputElement>(null);
    const [focused, setFocused] = React.useState(false);

    // Focus again when the field comes back (e.g. after a wrong code was rejected and cleared).
    React.useEffect(() => {
        if (autoFocus && !disabled) ref.current?.focus();
    }, [autoFocus, disabled]);

    const change = (e: React.ChangeEvent<HTMLInputElement>) => {
        const next = e.target.value.replace(/\D/g, "").slice(0, length);
        if (next === value) return;
        onChange(next);
        if (next.length === length) onComplete?.(next);
    };

    // Keep the caret at the end: the boxes are filled left to right.
    const toEnd = () => {
        const el = ref.current;
        if (el) requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length));
    };

    const active = Math.min(value.length, length - 1);

    return (
        <div className={cn("relative inline-flex gap-2", disabled && "opacity-50", className)}>
            {Array.from({ length }, (_, i) => (
                <div
                    key={i}
                    aria-hidden
                    className={cn(
                        "grid size-11 place-items-center rounded-lg border bg-background font-mono text-lg font-medium text-foreground transition-colors",
                        invalid ? "border-danger" : "border-input",
                        focused && i === active && !disabled && "border-ring ring-2 ring-ring/30"
                    )}
                >
                    {value[i] ?? (focused && i === active && !disabled ? <span className="h-5 w-px animate-pulse bg-foreground" /> : null)}
                </div>
            ))}
            <input
                ref={ref}
                id={id}
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                maxLength={length}
                value={value}
                disabled={disabled}
                aria-invalid={invalid || undefined}
                onChange={change}
                onFocus={() => { setFocused(true); toEnd(); }}
                onBlur={() => setFocused(false)}
                onClick={toEnd}
                onKeyUp={toEnd}
                className="absolute inset-0 h-full w-full cursor-text bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent disabled:cursor-not-allowed"
                {...aria}
            />
        </div>
    );
}
