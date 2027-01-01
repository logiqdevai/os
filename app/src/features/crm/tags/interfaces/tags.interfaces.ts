import type { TaggableEntityType } from "@/features/crm/common/interfaces/crm-common.interfaces";

export interface Tag {
    id: string;
    name: string;
    slug: string;
    color: string | null;
    entity_types: string[];
    usage: number;
}

export interface CreateTagDto {
    name: string;
    color?: string;
    /** Restrict the tag to these record types (empty / omitted = any record). */
    entity_types?: string[];
}

export interface SetTaggingsDto {
    entity_type: TaggableEntityType;
    entity_id: string;
    tag_ids: string[];
}
