import { Prisma } from 'generated/prisma';

export interface PreparedValues {
    upserts: { definition_id: string; value: Prisma.InputJsonValue; value_text: string | null }[];
    deletes: string[];
}

export interface FieldOption { value: string; label: string }

export interface FieldValidation { min?: number; max?: number; max_length?: number; pattern?: string }
