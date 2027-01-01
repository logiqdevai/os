import { TimesheetStatus } from 'generated/prisma';

/** Timesheet statuses that accept new or changed entries. */
export const OPEN_TIMESHEET_STATUSES: TimesheetStatus[] = [TimesheetStatus.OPEN, TimesheetStatus.REJECTED];
