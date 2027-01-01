export interface PreflightIssue {
    kind: string;
    severity: 'error' | 'warning' | 'info';
    message: string;
}
