import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { crmKeys, useCrmArchive, useCrmMutation, useCrmPatchById, useCrmRemove, useCrmUpdate } from "@/features/crm/common/hooks/use-crm-invalidate";
import * as service from "../services/contacts.services";
import type { ErrorToastMeta } from "@/lib/query/mutation-meta";

const KEY = crmKeys.contacts;

export const useContacts = (params: Record<string, unknown>, enabled = true) =>
    useQuery({ queryKey: [...KEY, "list", params], queryFn: () => service.getContacts(params), placeholderData: keepPreviousData, enabled });
export const useContact = (id: string | undefined) => useQuery({ queryKey: [...KEY, "detail", id], queryFn: () => service.getContact(id as string), enabled: !!id });
export const useContactLookup = (search: string, company_id?: string, enabled = true) =>
    useQuery({ queryKey: [...KEY, "lookup", search, company_id], queryFn: () => service.lookupContacts({ search: search || undefined, company_id, limit: 20 }), enabled, placeholderData: keepPreviousData });

export const useCreateContact = (meta: ErrorToastMeta = { errorTitle: "Could not create contact" }) => useCrmMutation(service.createContact, meta, "linked");
/** Optimistic; pass display objects through `optimistic`. */
export const useUpdateContact = (meta: ErrorToastMeta = { errorTitle: "Could not update contact" }) => useCrmUpdate(KEY, service.updateContact, meta);
export const useArchiveContact = () => useCrmArchive(KEY, service.archiveContact, { errorTitle: "Could not archive contact" });
export const useRestoreContact = () => useCrmPatchById(KEY, service.restoreContact, () => ({ archived_at: null }), { errorTitle: "Could not restore contact" });
export const useDeleteContact = () => useCrmRemove(KEY, service.deleteContact, { errorTitle: "Could not delete contact" });
export const useExportContacts = () => useMutation({ mutationFn: service.exportContacts, meta: { errorTitle: "Could not export" } });
