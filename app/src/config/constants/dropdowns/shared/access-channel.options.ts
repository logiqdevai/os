import type { DropdownOption } from "@/lib/dropdown-option-label.utils";
import type { AccessChannel } from "@/interfaces/access-channel/access-channel.interface";

/** Channel labels (audit log, activity feed, record timelines). */
export const AccessChannelFormOptions: DropdownOption<AccessChannel>[] = [
    { id: "UI", label: "App" },
    { id: "API", label: "API" },
    { id: "MCP", label: "MCP" },
    { id: "ASSISTANT", label: "AI assistant" },
    { id: "AUTOMATION", label: "Automation" },
    { id: "SYSTEM", label: "System" },
];
export const AccessChannelFilterOptions: DropdownOption<AccessChannel | "all">[] = [{ id: "all", label: "Any channel" }, ...AccessChannelFormOptions];
