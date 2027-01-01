import { useQuery } from "@tanstack/react-query";
import { CRM_KEY, CRM_RECORD_KEYS, crmKeys, useCrmMutation, useCrmRemove, useCrmUpdate } from "@/features/crm/common/hooks/use-crm-invalidate";
import { STALE } from "@/lib/query/stale";
import { patchEntity, useOptimisticMutation } from "@/lib/query/optimistic";
import type { SetTaggingsDto } from "../interfaces/tags.interfaces";
import type { TagRef } from "@/features/crm/common/interfaces/crm-common.interfaces";
import * as service from "../services/tags.services";

/** Records show the tag chips (name, colour): renaming or deleting a tag refreshes them too. */
const TAG_SCOPE = [crmKeys.tags, ...CRM_RECORD_KEYS];

export const useTags = (entity_type?: string, enabled = true) =>
    useQuery({ queryKey: [...crmKeys.tags, entity_type ?? "all"], queryFn: () => service.getTags(entity_type), staleTime: STALE.config, enabled });

export const useCreateTag = () => useCrmMutation(service.createTag, { errorTitle: "Could not create tag" }, [crmKeys.tags]);
/** Optimistic. */
export const useUpdateTag = () => useCrmUpdate(crmKeys.tags, service.updateTag, { errorTitle: "Could not save tag" }, TAG_SCOPE);
export const useDeleteTag = () => useCrmRemove(crmKeys.tags, service.deleteTag, { errorTitle: "Could not delete tag" }, TAG_SCOPE);
/**
 * Optimistic: the record's tag chips change at once (`tags` = display objects, never sent).
 * `root` = the query root holding the record (CRM records by default; e.g. the projects root for project tags).
 */
export const useSetTaggings = (root: readonly unknown[] = CRM_KEY) =>
    useOptimisticMutation<TagRef[], SetTaggingsDto & { tags?: TagRef[] }>({
        // Records show tag chips; the tag list shows usage counts.
        roots: root === CRM_KEY ? CRM_RECORD_KEYS : [root],
        alsoInvalidate: [crmKeys.tags],
        meta: { errorTitle: "Could not update tags" },
        mutationFn: ({ tags: _t, ...dto }) => service.setTaggings(dto),
        apply: (qc, { entity_id, tags }) => { if (tags) patchEntity(qc, root, entity_id, { tags }); },
    });
