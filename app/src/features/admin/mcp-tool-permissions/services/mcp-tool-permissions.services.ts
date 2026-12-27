import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type { McpToolMode, McpToolPermission, McpToolPolicy } from "../interfaces/mcp-tool-permissions.interfaces";

const R = ApiRoutes.admin.mcpToolPermissions;

/** Member level: my modes for all my AI agents (any member). REST only: never exposed as MCP tools. */
export const getMyMcpToolPermissions = async (): Promise<{ items: McpToolPermission[] }> => (await axiosInstance.get(R.mine)).data;
export const setMyMcpToolPermission = async ({ tool, mode }: { tool: string; mode: McpToolMode }): Promise<McpToolPermission> =>
    (await axiosInstance.put(R.mineItem(tool), { mode })).data;

/** Organization policy (organizations.mcp_tools.manage); `null` = members choose. */
export const getMcpToolPolicy = async (): Promise<{ items: McpToolPolicy[] }> => (await axiosInstance.get(R.policy)).data;
export const setMcpToolPolicy = async ({ tool, mode }: { tool: string; mode: "ASK" | "BLOCK" | null }): Promise<McpToolPolicy> =>
    (mode ? await axiosInstance.put(R.policyItem(tool), { mode }) : await axiosInstance.delete(R.policyItem(tool))).data;
