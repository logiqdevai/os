import { Badge } from "@/components/ui/badge";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import {
    ProposalApprovalDecisionOptions, ProposalApprovalDecisionTone, ProposalStatusFormOptions, ProposalStatusTone, ProposalVersionStatusFormOptions, ProposalVersionStatusTone,
} from "@/config/constants/dropdowns/proposals/proposal-status.options";
import type { ProposalApprovalDecision, ProposalStatus, ProposalVersionStatus } from "@/features/proposals/interfaces/proposals.interfaces";
import { formatMoney } from "@/lib/format";
import { MemberCell } from "@/components/ui/member-avatar";
import type { MemberRef } from "@/interfaces/person/person.interface";

/** One status badge for list, editor and customer view (same tone everywhere). */
export function ProposalStatusBadge({ status }: { status: ProposalStatus }) {
    return <Badge variant={ProposalStatusTone[status]} title={status}>{getDropdownOptionLabel(ProposalStatusFormOptions, status)}</Badge>;
}

export function VersionStatusBadge({ status }: { status: ProposalVersionStatus }) {
    return <Badge variant={ProposalVersionStatusTone[status]} title={status}>{getDropdownOptionLabel(ProposalVersionStatusFormOptions, status)}</Badge>;
}

export function ApprovalDecisionBadge({ decision }: { decision: ProposalApprovalDecision }) {
    return <Badge variant={ProposalApprovalDecisionTone[decision]} title={decision}>{getDropdownOptionLabel(ProposalApprovalDecisionOptions, decision)}</Badge>;
}

export function MemberChip({ member, sub }: { member: MemberRef | null | undefined; sub?: string }) {
    if (!member) return <span className="text-muted-foreground">—</span>;
    return <MemberCell person={member.user} subtitle={sub} size="sm" className="inline-flex text-[13px]" />;
}

export const money = (value: string | number | null | undefined, currency: string) => formatMoney(value ?? 0, currency);
