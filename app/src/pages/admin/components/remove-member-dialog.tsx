import { Ban, UserX } from "lucide-react";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { useMemberRemovalPreview, useRemoveMember } from "@/features/admin/members/hooks/use-members";
import type { MemberRemovalPreview } from "@/features/admin/members/interfaces/members.interfaces";
import { personName } from "@/lib/format";

interface RemoveMemberDialogProps {
    /** The member to remove; null closes the dialog. */
    member: { id: string; user: { email: string; display_name?: string | null; first_name?: string | null; last_name?: string | null } } | null;
    onClose: () => void;
    /** Called right after the removal starts (optimistic), e.g. to leave the member's detail page. */
    onRemoved?: () => void;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Labels of what is deleted with the membership (only non-zero counts are shown). */
const DELETED: [keyof MemberRemovalPreview["deleted"], string, string?][] = [
    ["role_assignments", "role assignment"],
    ["permission_grants", "direct permission"],
    ["branches", "branch link"],
    ["teams", "team membership"],
    ["project_memberships", "project membership"],
    ["task_assignments", "task assignment"],
    ["channel_memberships", "channel membership"],
    ["api_keys", "personal API key"],
    ["calendars", "personal calendar"],
    ["notifications", "notification"],
];

const KEPT: [keyof MemberRemovalPreview["kept"], string, string?][] = [
    ["companies", "company", "companies"],
    ["deals", "deal"],
    ["tasks", "task"],
    ["documents", "file"],
    ["messages", "message"],
    ["time_entries", "time entry", "time entries"],
];

/**
 * "Remove from organization" — permanent removal with a typed confirmation (the member's email). Loads
 * GET /members/:id/removal-preview to show what is deleted, what stays and why it cannot run.
 * @perm users.members.remove (+ employees.employees.delete when the member has an HR record)
 * @api GET /members/:id/removal-preview · DELETE /members/:id
 * @audit membership.removed
 */
export function RemoveMemberDialog({ member, onClose, onRemoved }: RemoveMemberDialogProps) {
    const preview = useMemberRemovalPreview(member?.id);
    const remove = useRemoveMember();
    const p = preview.data;
    const blocked = !!p?.blockers.length;
    const name = member ? personName(member.user) : "";

    const confirm = () => {
        if (!member) return;
        remove.mutate(member.id);
        onRemoved?.();
        onClose();
    };

    const deleted = p ? DELETED.filter(([k]) => p.deleted[k] > 0).map(([k, one, many]) => plural(p.deleted[k], one, many)) : [];
    const kept = p ? KEPT.filter(([k]) => p.kept[k] > 0).map(([k, one, many]) => plural(p.kept[k], one, many)) : [];

    return (
        <ConfirmationDialog
            isOpen={!!member}
            onClose={onClose}
            onConfirm={confirm}
            title={`Remove ${name} from the organization?`}
            description="This is permanent. Their membership is deleted and cannot be restored; to give them access again you must invite them again. Their user account stays."
            confirmText="Remove permanently"
            variant="destructive"
            icon={<UserX className="h-5 w-5" />}
            confirmPhrase={member?.user.email}
            confirmDisabled={!p || blocked}
        >
            {preview.isPending ? (
                <div className="space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-4 w-2/3" /></div>
            ) : preview.error ? (
                <ErrorState error={preview.error} onRetry={() => preview.refetch()} />
            ) : p && blocked ? (
                <ul className="space-y-2">
                    {p.blockers.map((b) => (
                        <li key={b.code} className="flex gap-2 rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-[13px] text-danger">
                            <Ban className="mt-0.5 size-4 shrink-0" /> {b.message}
                        </li>
                    ))}
                </ul>
            ) : p ? (
                <div className="space-y-3 text-[13px]">
                    <div>
                        <p className="font-medium text-foreground">Deleted</p>
                        <p className="mt-0.5 text-muted-foreground">
                            {[...(p.employee ? [`HR record ${p.employee.employee_number} (with its leave, attendance and performance data)`] : []), ...deleted, "personal settings and drafts"].join(" · ")}
                        </p>
                    </div>
                    <div>
                        <p className="font-medium text-foreground">Stays</p>
                        <p className="mt-0.5 text-muted-foreground">
                            {kept.length ? `${kept.join(" · ")} and other records they created. ` : "Records they created stay. "}
                            Their owner or author becomes empty; the audit log keeps their name.
                        </p>
                    </div>
                </div>
            ) : null}
        </ConfirmationDialog>
    );
}
