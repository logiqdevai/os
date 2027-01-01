import { ModuleKey } from 'generated/prisma';
import { RuleDefinition } from '../../engine/interfaces/rule-definition.interface';

export interface SystemTemplate {
    key: string;
    module: ModuleKey;
    name: string;
    description: string;
    category: string;
    definition: RuleDefinition;
}
