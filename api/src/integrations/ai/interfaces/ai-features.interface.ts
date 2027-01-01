import { ModuleKey } from 'generated/prisma';

/** One product feature that calls the organization's AI provider (01 §157). Shown in Admin → AI usage. */
export interface AiFeatureDefinition {
    /** App the feature belongs to; null for platform features (the in-app assistant). */
    module: ModuleKey | null;
    label: string;
    description: string;
}
