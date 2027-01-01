import { LedgerPlLine, LedgerRecordType } from 'generated/prisma';

export interface ReportRow {
    type: LedgerRecordType;
    date: Date;
    net: number;
    vat: number;
    gross: number;
    vat_percent: number;
    category_id: string | null;
    category_name: string;
    pl_line: LedgerPlLine;
    is_operating: boolean;
    company_id: string | null;
    company_name: string | null;
    project_id: string | null;
    source: string;
    recurring: boolean;
}
