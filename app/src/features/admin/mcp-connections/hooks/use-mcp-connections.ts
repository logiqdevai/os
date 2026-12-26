import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { removeEntity, useOptimisticMutation } from "@/lib/query/optimistic";
import * as service from "../services/mcp-connections.services";

const KEY = ["admin", "mcp-connections"] as const;

export const useMcpConnections = (params: Record<string, unknown>) =>
    useQuery({ queryKey: [...KEY, "list", params], queryFn: () => service.getMcpConnections(params), placeholderData: keepPreviousData });

export const useMcpServer = () => useQuery({ queryKey: [...KEY, "server"], queryFn: service.getMcpServer, staleTime: 5 * 60_000 });

/** Optimistic: the connection leaves the active list at once (its tokens stop working on the server). */
export const useRevokeMcpConnection = () =>
    useOptimisticMutation({ roots: [KEY], mutationFn: service.revokeMcpConnection, meta: { errorTitle: "Could not disconnect the MCP client" }, apply: (qc, id) => removeEntity(qc, KEY, id) });
