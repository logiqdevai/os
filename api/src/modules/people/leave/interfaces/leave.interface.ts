import { LeaveDayPart } from 'generated/prisma';

export interface PreviewDay { date: string; day_part: LeaveDayPart; days: number; hours: number }

/** A leave-type rule the request breaks. Recorded on the request (policy_warnings) and shown to the requester and approvers; never blocks. */
export interface LeavePolicyWarning { code: 'leave_notice_too_short' | 'leave_too_long' | 'leave_insufficient_balance' | 'leave_team_threshold' | 'leave_overlap'; message: string }
