import { LedgerPlLine } from 'generated/prisma';

export interface SeedCategory {
    key: string;
    name: string;
    pl: LedgerPlLine;
    operating?: boolean;
    children?: { key: string; name: string }[];
}
