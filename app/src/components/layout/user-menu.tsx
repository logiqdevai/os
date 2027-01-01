import { Link } from "react-router-dom";
import { BookOpen, LogOut, Moon, Palette, Plus, Sun, User } from "lucide-react";
import { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLogout, useSessionData } from "@/features/session/hooks/use-session";
import { useTheme } from "@/hooks/use-theme";
import { initials, personName } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AccountSpacesMenuGroup } from "./account-spaces-menu";
import { CreateOrganizationDialog } from "./create-organization-dialog";
import { Routes } from "@/routes/routes";

/**
 * Avatar menu: profile, theme, workspaces and client portals the account can open, sign out.
 * In the rail (`rail`) the whole row (avatar and, when the rail is expanded, the name) is the trigger and hovers like
 * the app rows above it.
 */
export function UserMenu({ rail, expanded = false, onOpenChange }: { rail?: boolean; expanded?: boolean; onOpenChange?: (open: boolean) => void }) {
    const session = useSessionData();
    const logout = useLogout();
    const { resolved, toggleTheme } = useTheme();
    const [createOpen, setCreateOpen] = useState(false);
    if (!session) return null;
    const name = personName(session.user);

    const avatar = (
        <Avatar className="size-7">
            {session.user.profile_photo_url && <AvatarImage src={session.user.profile_photo_url} alt="" />}
            <AvatarFallback className="bg-violet-soft text-[11px] font-medium text-violet">{initials(name)}</AvatarFallback>
        </Avatar>
    );

    return (
        <>
            <DropdownMenu onOpenChange={onOpenChange}>
                {rail ? (
                    <DropdownMenuTrigger
                        aria-label="Account menu"
                        title={expanded ? undefined : name}
                        className={cn(
                            "group/rail flex h-9 w-full flex-none items-center gap-3 rounded-[10px] text-left text-rail-foreground outline-none transition-colors focus-visible:ring-1 focus-visible:ring-white/50",
                            expanded && "hover:bg-rail-hover hover:text-white data-[state=open]:bg-rail-hover data-[state=open]:text-white"
                        )}
                    >
                        <span className={cn("grid size-9 flex-none place-items-center rounded-[10px] transition-colors", !expanded && "group-hover/rail:bg-rail-hover group-data-[state=open]/rail:bg-rail-hover")}>
                            {avatar}
                        </span>
                        <span className={cn("truncate pr-3 text-sm transition-opacity duration-150", expanded ? "opacity-100" : "opacity-0")}>{name}</span>
                    </DropdownMenuTrigger>
                ) : (
                    <DropdownMenuTrigger
                        className="flex items-center gap-2 rounded-md px-1 py-0.5 outline-none hover:bg-border-soft focus-visible:ring-1 focus-visible:ring-ring"
                        aria-label="Account menu"
                    >
                        {avatar}
                    </DropdownMenuTrigger>
                )}
                <DropdownMenuContent side={rail ? "right" : "bottom"} align="end" className="w-64">
                    <DropdownMenuLabel className="font-normal">
                        <div className="truncate text-[13px] font-medium text-foreground">{name}</div>
                        <div className="truncate text-xs text-muted-foreground">{session.user.email}</div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                        <Link to={Routes.settings.profile}>
                            <User /> Profile & security
                        </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={toggleTheme}>
                        {resolved === "dark" ? <Sun /> : <Moon />} {resolved === "dark" ? "Light mode" : "Dark mode"}
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <Link to={Routes.settings.appearance}>
                            <Palette /> Themes
                        </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <Link to={Routes.guide.root} target="_blank">
                            <BookOpen /> Guide & help
                        </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <AccountSpacesMenuGroup
                        current="workspace"
                        workspaceActions={
                            <DropdownMenuItem onSelect={() => setCreateOpen(true)}>
                                <Plus /> New organization
                            </DropdownMenuItem>
                        }
                    />
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => logout.mutate()} className="text-danger focus:text-danger">
                        <LogOut /> Sign out
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
            <CreateOrganizationDialog open={createOpen} onOpenChange={setCreateOpen} />
        </>
    );
}
