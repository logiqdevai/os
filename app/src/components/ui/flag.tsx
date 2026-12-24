import "country-flag-icons/3x2/flags.css";
import { Globe } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Country flag (country-flag-icons, 3:2) for a flag code from lib/locale-codes.utils (countryFlag / currencyFlag / languageFlag).
 * A missing code renders a neutral globe, so every option keeps the same width.
 */
export function Flag({ code, className, title }: { code: string | null | undefined; className?: string; title?: string }) {
    if (!code) return <Globe aria-hidden className={cn("h-3.5 w-[21px] shrink-0 text-muted-foreground", className)} />;
    return (
        <span
            role={title ? "img" : undefined}
            aria-label={title}
            aria-hidden={title ? undefined : true}
            className={cn(`flag:${code}`, /* flags.css is unlayered, so the size needs `!` to beat it. */ "h-3.5! w-[21px]! shrink-0 rounded-[2px] ring-1 ring-border", className)}
        />
    );
}
