import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useTheme } from "@/hooks/use-theme";

export function ThemeToggle() {
    const { resolved, toggleTheme } = useTheme();
    const label = resolved === "dark" ? "Switch to light theme" : "Switch to dark theme";
    const Icon = resolved === "dark" ? Sun : Moon;
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" aria-label={label} onClick={toggleTheme}>
                    <Icon />
                </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">{label}</TooltipContent>
        </Tooltip>
    );
}
