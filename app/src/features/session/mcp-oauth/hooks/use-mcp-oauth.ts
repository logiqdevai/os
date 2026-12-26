import { useMutation, useQuery } from "@tanstack/react-query";
import * as service from "../services/mcp-oauth.services";

export const useMcpAuthorizationRequest = (id: string | null) =>
    useQuery({ queryKey: ["mcp-oauth", "request", id], queryFn: () => service.getMcpAuthorizationRequest(id as string), enabled: !!id, retry: false, staleTime: Infinity });

/** Both decisions answer with the URL to send the browser back to the MCP client. */
export const useApproveMcpAuthorization = () => useMutation({ mutationFn: service.approveMcpAuthorization, meta: { errorTitle: "Could not connect the MCP client" } });
export const useDenyMcpAuthorization = () => useMutation({ mutationFn: service.denyMcpAuthorization, meta: { errorTitle: "Could not deny access" } });
