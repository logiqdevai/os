import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type { McpConnection, McpConnectionList, McpServerInfo } from "../interfaces/mcp-connections.interfaces";

const R = ApiRoutes.admin.mcpConnections;

export const getMcpConnections = async (params: Record<string, unknown>): Promise<McpConnectionList> => (await axiosInstance.get(R.list, { params })).data;
export const getMcpServer = async (): Promise<McpServerInfo> => (await axiosInstance.get(R.server)).data;
export const revokeMcpConnection = async (id: string): Promise<McpConnection> => (await axiosInstance.delete(R.revoke(id))).data;
