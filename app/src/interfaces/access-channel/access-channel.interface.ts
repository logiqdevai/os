/** Channel a change came from (API `AccessChannel`): the web app, the REST API, an MCP client, the in-app AI assistant, an automation or the platform. */
export type AccessChannel = "UI" | "API" | "MCP" | "ASSISTANT" | "AUTOMATION" | "SYSTEM";

/** Who and how, as stored on audit and activity rows. */
export interface ChannelInfo {
    channel?: AccessChannel | null;
    mcp_client_name?: string | null;
    service_account?: { id: string; name: string } | null;
    api_key?: { id: string; name: string; key_prefix?: string } | null;
}
