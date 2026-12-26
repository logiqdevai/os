import { MemberCell, type AvatarPerson } from "@/components/ui/member-avatar";

interface PersonCellProps {
    user: AvatarPerson | null | undefined;
    /** Second line under the name (defaults to the email). */
    sub?: string | null;
    className?: string;
    size?: "sm" | "md" | "lg";
}

const sizes = { sm: "sm", md: "md", lg: "xl" } as const;

/** Avatar + name + email, used in every admin list (the shared `MemberCell`). */
export function PersonCell({ user, sub, className, size = "md" }: PersonCellProps) {
    return <MemberCell person={user} subtitle={sub ?? user?.email} size={sizes[size]} className={className} />;
}
