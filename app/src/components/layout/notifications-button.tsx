import { Link } from "react-router-dom";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/** App bar bell: opens the notifications inbox; the badge shows unseen notifications. */
export function NotificationsButton({ unread, active }: { unread?: number; active?: boolean }) {
    const label = unread ? `Notifications (${unread} unseen)` : "Notifications";
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button asChild variant="ghost" size="icon" className={cn("relative", active && "bg-accent text-accent-foreground")}>
                    <Link to="/notifications" aria-label={label}>
                        <Bell />
                        {!!unread && (
                            <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full border-2 border-[var(--shell-bar)] bg-danger px-1 text-[10px] font-semibold leading-none text-white">
                                {unread > 99 ? "99+" : unread}
                            </span>
                        )}
                    </Link>
                </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Notifications</TooltipContent>
        </Tooltip>
    );
}
