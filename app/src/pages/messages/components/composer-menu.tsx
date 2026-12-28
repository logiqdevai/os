import type { ComponentProps, ReactNode } from "react";
import { Check } from "lucide-react";
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/**
 * Composer menus (+, timer, encryption, send later): roomy rows, a quiet heading and full-width separators.
 * Theme tokens only, so they follow light and dark mode.
 */
export function ComposerMenuContent({ className, ...props }: ComponentProps<typeof DropdownMenuContent>) {
    return <DropdownMenuContent side="top" sideOffset={8} className={cn("w-72 rounded-lg px-0 py-2", className)} {...props} />;
}

export function ComposerMenuLabel({ className, ...props }: ComponentProps<typeof DropdownMenuLabel>) {
    return <DropdownMenuLabel className={cn("px-4 pb-1.5 pt-1 text-[13px] font-normal text-muted-foreground", className)} {...props} />;
}

export function ComposerMenuSeparator({ className, ...props }: ComponentProps<typeof DropdownMenuSeparator>) {
    return <DropdownMenuSeparator className={cn("mx-0 my-2", className)} {...props} />;
}

interface ComposerMenuItemProps extends ComponentProps<typeof DropdownMenuItem> {
    icon?: ReactNode;
    /** Shows a check before the label (the current choice). */
    checked?: boolean;
    /** Right-aligned hint, e.g. a keyboard shortcut. */
    hint?: ReactNode;
}

export function ComposerMenuItem({ className, icon, checked, hint, children, ...props }: ComposerMenuItemProps) {
    return (
        <DropdownMenuItem className={cn("gap-3 rounded-none px-4 py-2 text-[15px] [&>svg]:size-[18px]", className)} {...props}>
            {checked !== undefined && <Check className={cn("-ml-1 size-4", !checked && "invisible")} aria-hidden />}
            {icon}
            <span className="min-w-0 flex-1 truncate">{children}</span>
            {hint && <span className="shrink-0 text-xs text-muted-foreground">{hint}</span>}
        </DropdownMenuItem>
    );
}
