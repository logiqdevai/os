import { Ban, CircleCheck, Hand, Users } from "lucide-react";
import type { DropdownOption } from "@/lib/dropdown-option-label.utils";
import type { McpToolMode } from "@/features/admin/mcp-tool-permissions/interfaces/mcp-tool-permissions.interfaces";
import type { ToolModeChoice } from "@/components/mcp/tool-mode-toggle";

/** McpToolMode — a member's own choice for one MCP tool, for all their AI agents (01 §75). */
export const McpToolModeOptions: DropdownOption<McpToolMode>[] = [
    { id: "ALLOW", label: "Always allow" },
    { id: "ASK", label: "Ask" },
    { id: "BLOCK", label: "Never" },
];

/** Organization policy for one MCP tool: "MEMBERS" = no policy row (members choose). */
export const McpToolPolicyOptions: DropdownOption<"MEMBERS" | "ASK" | "BLOCK">[] = [
    { id: "MEMBERS", label: "Members choose" },
    { id: "ASK", label: "Always ask" },
    { id: "BLOCK", label: "Never" },
];

/** Icon toggles (ToolModeToggle) of the same choices: ✓ allow · ✋ ask · ⊘ never. */
export const McpToolModeChoices: ToolModeChoice<McpToolMode>[] = [
    { id: "ALLOW", label: "Always allow", icon: CircleCheck },
    { id: "ASK", label: "Ask", icon: Hand },
    { id: "BLOCK", label: "Never", icon: Ban },
];
export const McpToolPolicyChoices: ToolModeChoice<"MEMBERS" | "ASK" | "BLOCK">[] = [
    { id: "MEMBERS", label: "Members choose", icon: Users },
    { id: "ASK", label: "Always ask", icon: Hand },
    { id: "BLOCK", label: "Never", icon: Ban },
];

/** Filters of the tool permission lists. */
export const McpToolModeFilterOptions: DropdownOption<"all" | McpToolMode>[] = [{ id: "all", label: "All modes" }, ...McpToolModeOptions];
export const McpToolPolicyFilterOptions: DropdownOption<"all" | "MEMBERS" | "ASK" | "BLOCK">[] = [{ id: "all", label: "All policies" }, ...McpToolPolicyOptions];
