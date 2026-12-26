import type { ReactNode } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { initials, personName } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface AvatarPerson {
    display_name?: string | null;
    first_name?: string | null;
    last_name?: string | null;
    email?: string | null;
    profile_photo_url?: string | null;
}

interface MemberAvatarProps {
    person: AvatarPerson | null | undefined;
    size?: AvatarSize;
    /** Show the name next to the avatar. */
    showName?: boolean;
    /** Text when nobody is set. */
    emptyLabel?: string;
    className?: string;
}

export type AvatarSize = "xs" | "sm" | "md" | "lg" | "xl";
const sizeClass = { xs: "size-5 text-[9px]", sm: "size-6 text-[10px]", md: "size-8 text-xs", lg: "size-10 text-sm", xl: "size-14 text-base" } as const;

/** The avatar circle alone: profile photo, initials while it loads or when there is none, dashed circle for nobody. */
export function PersonAvatarImage({ person, size = "sm", className }: { person: AvatarPerson | null | undefined; size?: AvatarSize; className?: string }) {
    const name = person ? personName(person) : "";
    return (
        <Avatar className={cn("flex-none", sizeClass[size], !person && "border border-dashed border-border-strong bg-transparent", className)}>
            {person?.profile_photo_url && <AvatarImage src={person.profile_photo_url} alt="" className="object-cover" />}
            <AvatarFallback className={cn("bg-secondary font-medium text-muted-foreground", !person && "bg-transparent")}>{person ? initials(name) : ""}</AvatarFallback>
        </Avatar>
    );
}

/** Small avatar (photo or initials) with an optional name; a tooltip shows the name when it is hidden. */
export function MemberAvatar({ person, size = "sm", showName, emptyLabel = "Unassigned", className }: MemberAvatarProps) {
    const name = person ? personName(person) : emptyLabel;
    const avatar = <PersonAvatarImage person={person} size={size} />;
    if (showName) {
        return (
            <span className={cn("inline-flex min-w-0 items-center gap-2", className)}>
                {avatar}
                <span className={cn("truncate text-[13px]", person ? "text-foreground" : "text-muted-foreground")}>{name}</span>
            </span>
        );
    }
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <span className={cn("inline-flex", className)} aria-label={name}>
                    {avatar}
                </span>
            </TooltipTrigger>
            <TooltipContent>{name}</TooltipContent>
        </Tooltip>
    );
}

/** Overlapping avatars of several people (max `max` shown, then +N); nobody → the dashed "Unassigned" avatar. */
export function MemberAvatarStack({ people, max = 3, size = "xs", emptyLabel = "Unassigned", className }: { people: { user: AvatarPerson }[]; max?: number; size?: AvatarSize; emptyLabel?: string; className?: string }) {
    if (!people.length) return <MemberAvatar person={null} size={size} emptyLabel={emptyLabel} className={className} />;
    const shown = people.slice(0, max);
    const extra = people.length - shown.length;
    return (
        <span className={cn("inline-flex items-center -space-x-1.5", className)}>
            {shown.map((p, i) => <MemberAvatar key={i} person={p.user} size={size} className="rounded-full ring-2 ring-background" />)}
            {extra > 0 && <span className={cn("inline-flex items-center justify-center rounded-full bg-secondary font-medium text-muted-foreground ring-2 ring-background", sizeClass[size])}>+{extra}</span>}
        </span>
    );
}

/** Avatar + name + optional second line (email, job title, role…): the person cell of tables and member lists. */
export function MemberCell({ person, subtitle, size = "md", emptyLabel = "Unassigned", className }: { person: AvatarPerson | null | undefined; subtitle?: ReactNode; size?: AvatarSize; emptyLabel?: string; className?: string }) {
    return (
        <div className={cn("flex min-w-0 items-center gap-2.5", className)}>
            <PersonAvatarImage person={person} size={size} />
            <div className="min-w-0">
                <div className={cn("truncate font-medium", person ? "text-foreground" : "text-muted-foreground", size === "xl" && "text-lg")}>{person ? personName(person) : emptyLabel}</div>
                {subtitle && <div className="truncate text-xs text-muted-foreground">{subtitle}</div>}
            </div>
        </div>
    );
}

/** Picker entry for a person (`EntityPicker` / `MultiPicker` items): name, avatar icon, email as search keyword and hint. */
export function memberPickerItem(id: string, person: AvatarPerson, hint?: ReactNode) {
    return { id, label: personName(person), keywords: person.email ?? "", icon: <PersonAvatarImage person={person} size="xs" />, hint: hint ?? person.email ?? undefined };
}
