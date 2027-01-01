import { BadRequestException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { Prisma } from 'generated/prisma';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { RuleCondition } from './interfaces/contracts.interface';
import { sha256 } from '@/shared/utils/crypto/hash.utils';

export const CONTRACT_READ = 'contracts.contracts.read';
export const CONFIDENTIAL_READ = 'contracts.confidential_terms.read';
export const INTERNAL_COMMENTS_READ = 'contracts.comments.internal.read';

/** Scope: organization-wide, or contracts in my branches / customers / projects / explicit resources, or owned by me. */
export function contractScopeWhere(ctx: OrgContext, key = CONTRACT_READ): Prisma.ContractWhereInput {
    const scope = ctx.scopeOf(key);
    // No grant for the key at all: match nothing (fail closed), never "everything".
    if (!scope) return { id: '00000000-0000-0000-0000-000000000000' };
    if (scope.organization) return {};
    const or: Prisma.ContractWhereInput[] = [];
    if (scope.branch_ids.length) or.push({ branch_id: { in: scope.branch_ids } });
    if (scope.customer_ids.length) or.push({ primary_company_id: { in: scope.customer_ids } });
    if (scope.resource_ids.length) or.push({ id: { in: scope.resource_ids } });
    if (scope.project_ids.length) or.push({ projects: { some: { project_id: { in: scope.project_ids } } } });
    if (ctx.membership_id) or.push({ owner_membership_id: ctx.membership_id });
    return or.length ? { OR: or } : { id: '00000000-0000-0000-0000-000000000000' };
}

export const newToken = () => randomBytes(32).toString('base64url');
export const memberName = (m: { user?: { display_name?: string | null; first_name?: string | null; last_name?: string | null; email?: string | null } | null } | null | undefined) =>
    m?.user ? m.user.display_name || [m.user.first_name, m.user.last_name].filter(Boolean).join(' ') || m.user.email || 'Member' : null;

/** Fields hidden without `contracts.confidential_terms.read` (01 §60 field-level permissions). */
const CONFIDENTIAL_FIELDS = ['total_value', 'one_time_value', 'recurring_value', 'payment_terms', 'billing_frequency', 'billing_model', 'risk_score', 'risk_level', 'risk_factors'] as const;

export function stripConfidential<T extends Record<string, any>>(ctx: OrgContext, contract: T): T & { confidential_hidden?: boolean } {
    if (!contract || ctx.can(CONFIDENTIAL_READ)) return contract;
    const copy: Record<string, any> = { ...contract };
    for (const f of CONFIDENTIAL_FIELDS) if (f in copy) copy[f] = null;
    copy.confidential_hidden = true;
    return copy as T & { confidential_hidden: boolean };
}

/** Deterministic content hash of a version's sections (04 §17, §40). */
export function sectionsHash(sections: { key: string; title: string; body: string | null; sort_order: number }[]) {
    const canonical = [...sections].sort((a, b) => a.sort_order - b.sort_order).map((s) => ({ key: s.key, title: s.title, body: s.body ?? '' }));
    return sha256(JSON.stringify(canonical));
}

/** Replace {{path.to.value}} tokens with resolved variables; unknown tokens stay visible so authors notice them. */
export function resolveVariables(text: string | null | undefined, vars: Record<string, string | null | undefined>) {
    if (!text) return text ?? null;
    return text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (m, key: string) => (vars[key] !== undefined && vars[key] !== null && vars[key] !== '' ? String(vars[key]) : m));
}

/** Template placeholders still present in the document (e.g. `contract.start_date`), deduplicated. */
export function unresolvedVariables(sections: { body: string | null }[]): string[] {
    const found = new Set<string>();
    for (const s of sections) for (const m of (s.body ?? '').matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)) found.add(m[1]);
    return [...found];
}

/** A document must never reach approvers or signers with unfilled `{{…}}` placeholders. */
export function assertNoUnresolvedVariables(sections: { body: string | null }[]) {
    const missing = unresolvedVariables(sections);
    if (missing.length) {
        throw new BadRequestException({
            message: `Fill in these values in the document first: ${missing.join(', ')}. Set the contract details (dates, payment terms) or edit the text, then submit again.`,
            code: 'unresolved_variables',
            missing,
        });
    }
}

/** Evaluate an approval-rule predicate (all conditions must match) against flat contract facts. */
export function matchesConditions(conditions: unknown, facts: Record<string, unknown>): boolean {
    const list = Array.isArray(conditions) ? (conditions as RuleCondition[]) : [];
    return list.every((c) => {
        const actual = facts[c.field];
        const num = (v: unknown) => (v === null || v === undefined || v === '' ? NaN : Number(v));
        switch (c.operator) {
            case '>': return num(actual) > num(c.value);
            case '>=': return num(actual) >= num(c.value);
            case '<': return num(actual) < num(c.value);
            case '<=': return num(actual) <= num(c.value);
            case '=': return String(actual) === String(c.value);
            case '!=': return String(actual) !== String(c.value);
            case 'in': return Array.isArray(c.value) && c.value.map(String).includes(String(actual));
            case 'not_in': return Array.isArray(c.value) && !c.value.map(String).includes(String(actual));
            default: return false;
        }
    });
}

export const maskEmail = (email: string) => {
    const [user, domain] = email.split('@');
    if (!domain) return email;
    return `${user.slice(0, 1)}${'•'.repeat(Math.max(1, Math.min(user.length - 1, 6)))}@${domain}`;
};

export const addMonths = (date: Date, months: number) => {
    const d = new Date(date);
    d.setUTCMonth(d.getUTCMonth() + months);
    return d;
};

/** +30 69•••••678 style mask for SMS recipients. */
export const maskPhone = (phone: string) => {
    const p = phone.replace(/[\s-]/g, '');
    return p.length <= 6 ? '•••' : `${p.slice(0, 5)}${'•'.repeat(Math.max(3, p.length - 8))}${p.slice(-3)}`;
};
