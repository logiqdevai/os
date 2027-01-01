import { Braces, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ProposalVariableOptions } from "@/config/constants/dropdowns/proposals/proposal-content.options";

/**
 * "Insert keyword" menu of proposal editors (sections and templates). Lists the keywords by their readable label
 * ("Contact name") and inserts the key (`{{contact.name}}`), which the API fills in when the proposal is sent.
 */
export function VariableMenu({ onInsert, disabled }: { onInsert: (token: string) => void; disabled?: boolean }) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button type="button" size="sm" variant="outline" disabled={disabled}><Braces /> Insert keyword <ChevronDown className="opacity-60" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-80 w-60 overflow-y-auto">
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Filled in when the proposal is sent</DropdownMenuLabel>
                {ProposalVariableOptions.map((v) => (
                    <DropdownMenuItem key={v.id} onSelect={() => onInsert(`{{${v.id}}}`)}>{v.label}</DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
