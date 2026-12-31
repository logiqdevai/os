import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type { Paginated } from "@/features/admin/teams/interfaces/teams.interfaces";
import type { CreateInvitationDto, Invitation, InvitationSendResult } from "../interfaces/invitations.interfaces";

const R = ApiRoutes.admin.invitations;

export const getInvitations = async (params: Record<string, unknown>): Promise<Paginated<Invitation>> => (await axiosInstance.get(R.list, { params })).data;
export const createInvitations = async (dto: CreateInvitationDto): Promise<{ results: InvitationSendResult[] }> => (await axiosInstance.post(R.list, dto)).data;
/** Resending keeps the expiry; `expires_in_days` extends it from now (required once the invitation has expired). */
export const resendInvitation = async ({ id, expires_in_days }: { id: string; expires_in_days?: number }): Promise<InvitationSendResult> =>
    (await axiosInstance.post(R.resend(id), expires_in_days ? { expires_in_days } : {})).data;
export const cancelInvitation = async (id: string): Promise<Invitation> => (await axiosInstance.post(R.cancel(id))).data;
