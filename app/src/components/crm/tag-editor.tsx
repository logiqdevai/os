import { useState } from "react";
import { Check, Plus, Tags } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { usePermission } from "@/hooks/use-permission";
import { cn } from "@/lib/utils";
import { useCreateTag, useSetTaggings, useTags } from "@/features/crm/tags/hooks/use-tags";
import type { TaggableEntityType, TagRef } from "@/features/crm/common/interfaces/crm-common.interfaces";
import { TagList } from "./crm-ui";

/**
 * Tags of a record (02 §28) — CRM records and projects. `queryRoot` = the query root holding the record, so its
 * chips update optimistically (defaults to the CRM root).
 * @perm applying tags = the record's update key · creating a new tag platform.tags.manage
 * @api GET /tags?entity_type= · PUT /taggings · POST /tags
 */
export function TagEditor({ entityType, entityId, tags, canEdit, queryRoot }: { entityType: TaggableEntityType; entityId: string; tags: TagRef[] | undefined; canEdit: boolean; queryRoot?: readonly unknown[] }) {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState("");
    const all = useTags(entityType, open);
    const setTags = useSetTaggings(queryRoot);
    const createTag = useCreateTag();
    const canManage = usePermission("platform.tags.manage");
    const selected = new Set((tags ?? []).map((t) => t.id));

    // Optimistic: the chips change at once (`tags` are the display objects); a refusal rolls back and toasts.
    const apply = (ids: string[], extra: TagRef[] = []) => {
        const known = [...(tags ?? []), ...(all.data ?? []), ...extra];
        const display = ids.map((id) => known.find((t) => t.id === id)).filter((t): t is TagRef => !!t).map(({ id, name, color }) => ({ id, name, color }));
        setTags.mutate({ entity_type: entityType, entity_id: entityId, tag_ids: ids, tags: display });
    };

    const toggle = (id: string) => apply(selected.has(id) ? [...selected].filter((x) => x !== id) : [...selected, id]);

    const exact = all.data?.some((t) => t.name.toLowerCase() === search.trim().toLowerCase());

    return (
        <div className="flex flex-wrap items-center gap-1.5">
            <TagList tags={tags} max={8} />
            {!tags?.length && !canEdit && <span className="text-xs text-muted-foreground">No tags</span>}
            {canEdit && (
                <Popover open={open} onOpenChange={setOpen}>
                    <PopoverTrigger asChild>
                        <Button variant="ghost" size="sm" className="h-6 px-1.5 text-xs" aria-label="Edit tags"><Tags className="size-3.5" /> {tags?.length ? "Edit" : "Add tag"}</Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-64 p-0" align="start">
                        <Command>
                            <CommandInput placeholder="Find or create a tag…" value={search} onValueChange={setSearch} />
                            <CommandList>
                                <CommandEmpty>{all.isPending ? "Loading…" : "No tags"}</CommandEmpty>
                                <CommandGroup>
                                    {all.data?.map((t) => (
                                        <CommandItem key={t.id} value={t.name} onSelect={() => toggle(t.id)}>
                                            <Check className={cn("size-4", selected.has(t.id) ? "opacity-100" : "opacity-0")} />
                                            {t.name}
                                        </CommandItem>
                                    ))}
                                    {canManage && search.trim() && !exact && (
                                        <CommandItem
                                            value={`__create ${search}`}
                                            onSelect={() => createTag.mutate({ name: search.trim(), ...(entityType === "PROJECT" && { entity_types: ["PROJECT"] }) }, {
                                                onSuccess: (t) => { apply([...selected, t.id], [t]); setSearch(""); },
                                            })}
                                        >
                                            <Plus className="size-4" /> Create “{search.trim()}”
                                        </CommandItem>
                                    )}
                                </CommandGroup>
                            </CommandList>
                        </Command>
                    </PopoverContent>
                </Popover>
            )}
        </div>
    );
}
