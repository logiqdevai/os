import { NumberResetPolicy } from 'generated/prisma';

export interface AllocateNumberOptions {
    /** Override the default prefix for the entity type. */
    prefix?: string;
    reset_policy?: NumberResetPolicy;
    padding?: number;
    /** Date that decides the year (defaults to now). */
    date?: Date;
}
