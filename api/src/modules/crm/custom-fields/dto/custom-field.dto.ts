import { z } from 'zod';
import { CustomFieldType, RecordEntityType } from 'generated/prisma';

/** CRM record types that carry custom fields (02 §24). */
export const CUSTOM_FIELD_ENTITIES = [RecordEntityType.CRM_COMPANY, RecordEntityType.CRM_CONTACT, RecordEntityType.CRM_LEAD, RecordEntityType.CRM_DEAL] as const;
export type CustomFieldEntity = (typeof CUSTOM_FIELD_ENTITIES)[number];

/** Field types the CRM forms can render and the API can validate (02 §24). Reference types (team/company/contact/deal) come later. */
export const SUPPORTED_FIELD_TYPES = [
    CustomFieldType.TEXT, CustomFieldType.LONG_TEXT, CustomFieldType.NUMBER, CustomFieldType.DECIMAL, CustomFieldType.CURRENCY,
    CustomFieldType.PERCENTAGE, CustomFieldType.BOOLEAN, CustomFieldType.DATE, CustomFieldType.DATETIME, CustomFieldType.EMAIL,
    CustomFieldType.PHONE, CustomFieldType.URL, CustomFieldType.DROPDOWN, CustomFieldType.MULTI_SELECT, CustomFieldType.RADIO, CustomFieldType.USER,
] as const;
export const OPTION_TYPES: CustomFieldType[] = [CustomFieldType.DROPDOWN, CustomFieldType.MULTI_SELECT, CustomFieldType.RADIO];

const EntitySchema = z.enum(CUSTOM_FIELD_ENTITIES);

export const FieldOptionSchema = z.object({
    value: z.string().trim().min(1).max(80).describe('Stored value sent and returned through the API. Must be unique within the field.'),
    label: z.string().trim().min(1).max(120).describe('Label shown to people.'),
    color: z.string().max(20).optional().describe('Color tone: `neutral`, `info`, `success`, `warning`, `danger` or `violet`.'),
});

export const FieldValidationSchema = z.object({
    min: z.number().optional().describe('Numeric types: smallest allowed value.'),
    max: z.number().optional().describe('Numeric types: largest allowed value.'),
    max_length: z.number().int().min(1).max(10000).optional().describe('Text types: maximum length. Defaults to 500, or 10,000 for `LONG_TEXT`.'),
    pattern: z.string().max(200).optional().describe('Text types: regular expression the value must match.'),
}).partial();

export const CreateCustomFieldSchema = z.object({
    /** Stable API identifier (02 §26): snake_case, immutable after create. */
    key: z.string().trim().regex(/^[a-z][a-z0-9_]{1,49}$/, 'Use snake_case: a letter, then letters, digits or underscores (2–50 characters)').meta({ description: 'Stable API identifier used as the key in `custom_fields` on records. snake_case, 2–50 characters, unique in the organization. Cannot be changed later.', example: 'contract_tier' }),
    label: z.string().trim().min(1).max(120).describe('Label shown on forms and detail pages.'),
    description: z.string().max(500).optional().nullable().describe('Help text shown with the field.'),
    type: z.enum(SUPPORTED_FIELD_TYPES).describe('Value type. Values are validated against it: numbers for `NUMBER` (whole), `DECIMAL`, `CURRENCY` and `PERCENTAGE`; `YYYY-MM-DD` for `DATE`; ISO 8601 for `DATETIME`; `true` / `false` for `BOOLEAN`; an option `value` for `DROPDOWN` and `RADIO`; an array of option values for `MULTI_SELECT`; a membership ID for `USER`. Cannot change once records have a value.'),
    /** More than one entity type = a shared field (02 §25). */
    entity_types: z.array(EntitySchema).min(1).describe('Record types that carry the field. More than one makes it a shared field (`is_shared`).'),
    group_id: z.string().uuid().optional().nullable().describe('Field group to show the field in; `null` for ungrouped.'),
    is_required: z.boolean().optional().describe('When `true`, records must have a value on create, and an update cannot clear it. Default `false`.'),
    options: z.array(FieldOptionSchema).max(200).optional().nullable().describe('Choices for `DROPDOWN`, `MULTI_SELECT` and `RADIO` (at least one, up to 200, unique values). Ignored for other types. An option still used by records cannot be removed.'),
    default_value: z.unknown().optional().describe('Value applied to new records that do not send one. Validated like a record value.'),
    validation: FieldValidationSchema.optional().nullable().describe('Extra validation rules for values.'),
    is_searchable: z.boolean().optional().describe('Include values in search. Default `true`.'),
    is_filterable: z.boolean().optional().describe('Offer the field as a list filter. Default `true`.'),
    is_sortable: z.boolean().optional().describe('Offer the field as a sort column. Default `false`.'),
    sort_order: z.number().int().min(0).max(10000).optional().describe('Display position; lower comes first. Defaults to after the last field.'),
});
export type CreateCustomFieldInput = z.infer<typeof CreateCustomFieldSchema>;

export const UpdateCustomFieldSchema = CreateCustomFieldSchema.omit({ key: true }).partial();
export type UpdateCustomFieldInput = z.infer<typeof UpdateCustomFieldSchema>;

export const CustomFieldQuerySchema = z.object({
    entity_type: EntitySchema.optional().describe('Only fields that apply to this record type.'),
    include_archived: z.preprocess((v) => v === 'true' || v === true, z.boolean()).optional().describe('Pass `true` to include archived fields.'),
});
export type CustomFieldQuery = z.infer<typeof CustomFieldQuerySchema>;

export const ReorderFieldsSchema = z.object({ ids: z.array(z.string().uuid()).min(1).max(500).describe('Field IDs in the new display order (1–500).') });

export const CreateFieldGroupSchema = z.object({
    name: z.string().trim().min(1).max(80).describe('Group name, shown as a section heading on forms. Unique in the organization (case-insensitive) when creating.'),
    description: z.string().max(300).optional().nullable().describe('Short description of the group.'),
    sort_order: z.number().int().min(0).max(10000).optional().describe('Display position; lower comes first. Default 0.'),
});
export const UpdateFieldGroupSchema = CreateFieldGroupSchema.partial();
export type CreateFieldGroupInput = z.infer<typeof CreateFieldGroupSchema>;
export type UpdateFieldGroupInput = z.infer<typeof UpdateFieldGroupSchema>;

/** `custom_fields` on create/update of a company, contact, lead or deal: `{ <key>: value | null }`. */
export const CustomFieldValuesSchema = z.record(z.string(), z.unknown());
export type CustomFieldValuesInput = z.infer<typeof CustomFieldValuesSchema>;

export const SetValuesSchema = z.object({
    entity_type: EntitySchema,
    entity_id: z.string().uuid(),
    values: CustomFieldValuesSchema,
});
