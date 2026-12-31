import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type { MyOrganization, OrganizationRemoved } from "../interfaces/organizations.interfaces";

export const getMyOrganizations = async (): Promise<MyOrganization[]> => (await axiosInstance.get(ApiRoutes.admin.organizations.mine)).data;

/** Removes `id` (01 §103). The organization is named in the header: it may differ from the one the app is working in. */
export const removeOrganization = async (id: string): Promise<OrganizationRemoved> =>
    (await axiosInstance.delete(ApiRoutes.admin.organization.profile, { headers: { "X-Organization-Id": id } })).data;
