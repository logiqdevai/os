export interface RuleCondition { field: string; operator: string; value: number | string | boolean }

export interface RuleStep { step: number; name?: string; approver_membership_id?: string; approver?: { membership_id?: string } }
