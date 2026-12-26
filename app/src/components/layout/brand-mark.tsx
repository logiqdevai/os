import { cn } from "@/lib/utils";
import { useSessionData } from "@/features/session/hooks/use-session";
import { initials } from "@/lib/format";

/**
 * Organization logo (falls back to an initials tile). The logo keeps its aspect ratio inside the box (never cropped);
 * `onDark` prefers the dark-background variant, e.g. on the always-dark rail.
 */
export function BrandMark({ className, onDark }: { className?: string; onDark?: boolean }) {
    const session = useSessionData();
    const org = session?.active_organization;
    const logo = (onDark && org?.logo_dark_url) || org?.logo_url;
    if (logo) return <img src={logo} alt={org?.display_name} className={cn("size-8 object-contain", className)} />;
    return (
        <div className={cn("grid size-8 place-items-center rounded-lg bg-primary text-[13px] font-semibold text-primary-foreground", className)}>
            {org ? initials(org.display_name) : "L"}
        </div>
    );
}
