import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type { McpAuthorizationDecision, McpAuthorizationRequest } from "../interfaces/mcp-oauth.interfaces";

const R = ApiRoutes.mcpOAuth;

export const getMcpAuthorizationRequest = async (id: string): Promise<McpAuthorizationRequest> => (await axiosInstance.get(R.request(id))).data;
/** `organization_ids`: every organization the client may act in; `default_organization_id`: where calls that name none run. */
export const approveMcpAuthorization = async ({ id, organization_ids, default_organization_id }: { id: string; organization_ids: string[]; default_organization_id: string }): Promise<McpAuthorizationDecision> =>
    (await axiosInstance.post(R.approve(id), { organization_ids, default_organization_id })).data;
export const denyMcpAuthorization = async (id: string): Promise<McpAuthorizationDecision> => (await axiosInstance.post(R.deny(id))).data;
