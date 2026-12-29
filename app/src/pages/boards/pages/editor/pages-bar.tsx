import { ChevronDown, FileText, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/** Page switcher (top-left of the canvas): boards have pages like design files (21 §7). */
export function PagesBar({ pages, current, canEdit, onSwitch, onAdd }: { pages: { id: string; name: string }[]; current: string; canEdit: boolean; onSwitch: (id: string) => void; onAdd: () => void }) {
    if (!pages.length) return null;
    const active = pages.find((p) => p.id === current) ?? pages[0];
    return (
        <div className="absolute left-3 top-3 z-20">
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="h-8 max-w-[12rem] bg-popover shadow-sm" aria-label="Pages">
                        <FileText className="size-4" /><span className="truncate">{active.name}</span>{pages.length > 1 && <span className="text-xs text-muted-foreground">{pages.length}</span>}<ChevronDown className="size-3.5" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-56">
                    {pages.map((p) => (
                        <DropdownMenuItem key={p.id} onClick={() => onSwitch(p.id)} className={cn(p.id === active.id && "font-medium")}>
                            <FileText className="size-4" /><span className="truncate">{p.name}</span>
                        </DropdownMenuItem>
                    ))}
                    {canEdit && (
                        <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={onAdd}><Plus className="size-4" />Add page</DropdownMenuItem>
                        </>
                    )}
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
    );
}
