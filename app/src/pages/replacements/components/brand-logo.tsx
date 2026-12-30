import { cn } from "@/lib/utils";
import type { ReplacedApp } from "../utils/replacements.data";

const SIZES = {
    sm: "size-9 rounded-lg p-1.5",
    md: "size-11 rounded-xl p-2",
} as const;

/**
 * A market product's logo on a light plate. Third-party logos are made for light backgrounds, so the plate stays
 * light in both themes (a deliberate exception to theme tokens); its ring uses the theme border.
 */
export function BrandLogo({ app, size = "md", className }: { app: ReplacedApp; size?: keyof typeof SIZES; className?: string }) {
    return (
        <span className={cn("grid flex-none place-items-center bg-white shadow-sm ring-1 ring-border", SIZES[size], className)}>
            <img src={app.logo} alt={`${app.name} logo`} loading="lazy" className="size-full object-contain" />
        </span>
    );
}
