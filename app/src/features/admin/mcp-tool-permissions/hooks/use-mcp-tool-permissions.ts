import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import * as s from "../services/mcp-tool-permissions.services";

export const MCP_TOOL_PERMISSIONS_KEY = ["admin", "mcp-tool-permissions"] as const;
const MINE = [...MCP_TOOL_PERMISSIONS_KEY, "mine"] as const;
const POLICY = [...MCP_TOOL_PERMISSIONS_KEY, "policy"] as const;

/** Modes changed: my list, the policy list and the "Your tools" list of the MCP screens (it hides Never tools). */
export const invalidateMcpToolPermissions = (qc: QueryClient) => {
    qc.invalidateQueries({ queryKey: MCP_TOOL_PERMISSIONS_KEY });
    qc.invalidateQueries({ queryKey: ["admin", "mcp-connections", "server"] });
};

export const useMyMcpToolPermissions = (enabled = true) => useQuery({ queryKey: MINE, queryFn: s.getMyMcpToolPermissions, enabled });
export const useSetMyMcpToolPermission = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: s.setMyMcpToolPermission,
        meta: { errorTitle: "Could not change the permission" },
        onSuccess: () => invalidateMcpToolPermissions(qc),
    });
};

export const useSetMyMcpToolPermissionsBulk = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: s.setMyMcpToolPermissionsBulk,
        meta: { errorTitle: "Could not change the permissions" },
        onSuccess: () => invalidateMcpToolPermissions(qc),
    });
};

export const useMcpToolPolicy = () => useQuery({ queryKey: POLICY, queryFn: s.getMcpToolPolicy });
export const useSetMcpToolPolicy = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: s.setMcpToolPolicy,
        meta: { errorTitle: "Could not change the policy" },
        onSuccess: () => invalidateMcpToolPermissions(qc),
    });
};
export const useSetMcpToolPolicyBulk = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: s.setMcpToolPolicyBulk,
        meta: { errorTitle: "Could not change the policy" },
        onSuccess: () => invalidateMcpToolPermissions(qc),
    });
};
