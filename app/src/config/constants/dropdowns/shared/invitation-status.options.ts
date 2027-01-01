import type { DropdownOption } from "@/lib/dropdown-option-label.utils";
import type { InvitationStatus } from "@/interfaces/invitation/invitation.interface";

/** Invitation.status (01 §66). */
export const InvitationStatusOptions: DropdownOption<InvitationStatus>[] = [
    { id: "PENDING", label: "Pending" },
    { id: "ACCEPTED", label: "Accepted" },
    { id: "EXPIRED", label: "Expired" },
    { id: "CANCELLED", label: "Cancelled" },
    { id: "REJECTED", label: "Declined" },
];
