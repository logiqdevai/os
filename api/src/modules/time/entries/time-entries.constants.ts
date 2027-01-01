import { Prisma } from 'generated/prisma';
import { MEMBER_SUMMARY_SELECT } from '@/shared/constants/person-select';

/** 18 §7 — what 08 Billing reads of an entry it puts on an invoice. */
export const INVOICEABLE_SELECT = {
    id: true, date: true, status: true, is_billable: true, invoice_id: true, billable_minutes: true, billing_rate_amount: true, billing_currency: true, billable_amount: true,
    description: true, project_id: true, activity_type_id: true,
    project: { select: { id: true, name: true, code: true, company_id: true } },
    activity_type: { select: { id: true, name: true } },
    task: { select: { id: true, number: true, title: true, team: { select: { task_key: true } } } },
    membership: { select: MEMBER_SUMMARY_SELECT },
} satisfies Prisma.TimeEntrySelect;
