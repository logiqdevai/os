/** "expense_claims" → "Expense claims". */
export const permissionLabel = (s: string) => {
    const t = s.replace(/[_.]/g, " ");
    return t.charAt(0).toUpperCase() + t.slice(1);
};
