import { Bot, Code2, Monitor, Sparkles, Workflow, Cog } from "lucide-react";
import type { AccessChannel, ChannelInfo } from "@/interfaces/access-channel/access-channel.interface";
import { cn } from "@/lib/utils";

export const CHANNEL_ICONS: Record<AccessChannel, typeof Monitor> = { UI: Monitor, API: Code2, MCP: Bot, ASSISTANT: Sparkles, AUTOMATION: Workflow, SYSTEM: Cog };

/** "via API", "via MCP (Claude Code)", "via automation". Null for changes made in the app (the default). */
export function channelText(info: ChannelInfo): string | null {
    switch (info.channel) {
        case "API":
            return info.api_key ? `via API (${info.api_key.name})` : "via API";
        case "MCP":
            return info.mcp_client_name ? `via MCP (${info.mcp_client_name})` : "via MCP";
        case "ASSISTANT":
            return "via AI assistant";
        case "AUTOMATION":
            return "via automation";
        default:
            return null;
    }
}

/** Who made a change when no person did: the service account behind an API key or MCP client. */
export function nonPersonActor(info: ChannelInfo): string | null {
    return info.service_account ? `${info.service_account.name} (service account)` : null;
}

/**
 * Small inline label for the channel behind a change. Renders nothing for app changes unless `showApp` is set,
 * so timelines only call out API, MCP and automation changes.
 */
export function ChannelBadge({ info, showApp = false, className }: { info: ChannelInfo; showApp?: boolean; className?: string }) {
    const channel = info.channel ?? "SYSTEM";
    const text = channelText(info) ?? (showApp ? (channel === "UI" ? "App" : "System") : null);
    if (!text) return null;
    const Icon = CHANNEL_ICONS[channel];
    return (
        <span className={cn("inline-flex min-w-0 items-center gap-1 text-xs text-muted-foreground", className)} title={text}>
            <Icon className="size-3 flex-none" aria-hidden />
            <span className="truncate">{text}</span>
        </span>
    );
}

/**
 * Timeline text for who made a change and how: "Anna", "Anna · via API", "Billing sync (service account) · via MCP (Claude Code)".
 * `personName` is the already formatted person, when a person acted.
 */
export function actorWithChannel(personName: string | null | undefined, info: ChannelInfo): string {
    const who = personName || nonPersonActor(info) || "System";
    const how = channelText(info);
    return how ? `${who} · ${how}` : who;
}
