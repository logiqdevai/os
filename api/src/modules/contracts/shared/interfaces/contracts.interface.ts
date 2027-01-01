export interface RuleCondition {
    field: string;
    operator: '>' | '>=' | '<' | '<=' | '=' | '!=' | 'in' | 'not_in';
    value: unknown;
}
