import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/** True when the value is HTML (has at least one tag); the API treats it the same way when sending. */
export const isHtmlSignature = (value: string | null | undefined) => !!value && /<([a-z][a-z0-9]*)\b[^>]*>/i.test(value);

interface SignatureFieldProps {
    id?: string;
    value: string | null | undefined;
    onChange: (value: string) => void;
    onBlur?: () => void;
    placeholder?: string;
}

/**
 * Email signature input: plain text, or HTML pasted from a signature generator (links, logo, inline styles).
 * HTML shows a live preview in a sandboxed frame, as the customer's mail app will show it (white background, no scripts).
 */
export function SignatureField({ id, value, onChange, onBlur, placeholder }: SignatureFieldProps) {
    const html = isHtmlSignature(value);
    return (
        <div className="space-y-2">
            <Textarea
                id={id}
                rows={html ? 5 : 3}
                value={value ?? ""}
                onChange={(e) => onChange(e.target.value)}
                onBlur={onBlur}
                placeholder={placeholder ?? "— The Support Team\nsupport@yourcompany.com"}
                className={cn(html && "font-mono text-xs")}
                spellCheck={!html}
            />
            {html && (
                <div className="overflow-hidden rounded-md border border-border">
                    <div className="border-b border-border bg-muted px-2.5 py-1 text-xs text-muted-foreground">Preview</div>
                    <iframe title="Signature preview" sandbox="" srcDoc={`<body style="margin:12px;font-family:Arial,sans-serif;font-size:14px;color:#111">${value}</body>`} className="h-32 w-full bg-white" />
                </div>
            )}
        </div>
    );
}
