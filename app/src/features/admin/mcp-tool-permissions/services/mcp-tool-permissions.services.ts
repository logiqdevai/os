import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type { McpToolMode, McpToolPermission, McpToolPolicy } from "../interfaces/mcp-tool-permissions.interfaces";

const R = ApiRoutes.admin.mcpToolPermissions;

/** Member level: my modes for all my AI agents (any member). REST only: never exposed as MCP tools. */
export const getMyMcpToolPermissions = async (): Promise<{ items: McpToolPermission[] }> => (await axiosInstance.get(R.mine)).data;
export const setMyMcpToolPermission = async ({ tool, mode }: { tool: string; mode: McpToolMode }): Promise<McpToolPermission> =>
    (await axiosInstance.put(R.mineItem(tool), { mode })).data;
/** Bulk (all tools or one module): locked tools get the loosest mode they may have (`limited`). */
export const setMyMcpToolPermissionsBulk = async ({ tools, mode }: { tools: string[]; mode: McpToolMode }): Promise<{ items: McpToolPermission[]; changed: number; limited: number }> =>
    (await axiosInstance.put(R.mine, { tools, mode })).data;

/** Organization policy (organizations.mcp_tools.manage); `null` = members choose. */
export const getMcpToolPolicy = async (): Promise<{ items: McpToolPolicy[] }> => (await axiosInstance.get(R.policy)).data;
export const setMcpToolPolicy = async ({ tool, mode }: { tool: string; mode: "ASK" | "BLOCK" | null }): Promise<McpToolPolicy> =>
    (mode ? await axiosInstance.put(R.policyItem(tool), { mode }) : await axiosInstance.delete(R.policyItem(tool))).data;
export const setMcpToolPolicyBulk = async ({ tools, mode }: { tools: string[]; mode: "ASK" | "BLOCK" | null }): Promise<{ changed: number }> =>
    (await axiosInstance.put(R.policy, { tools, mode })).data;
