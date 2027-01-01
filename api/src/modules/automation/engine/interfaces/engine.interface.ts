// -------------------------------------------------------------------------------------------------
// Conditions (20 §2)
// -------------------------------------------------------------------------------------------------
export interface ConditionResult {
    path: string;
    operator: string;
    expected: unknown;
    actual: unknown;
    passed: boolean;
}
