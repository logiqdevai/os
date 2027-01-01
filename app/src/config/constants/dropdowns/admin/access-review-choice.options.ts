import type { AccessReviewDecision } from "@/features/admin/access-reviews/interfaces/access-reviews.interfaces";

export type Choice = Exclude<AccessReviewDecision, "PENDING">;

export const AccessReviewChoiceOptions: { id: Choice; label: string }[] = [
    { id: "CERTIFIED", label: "Certify" },
    { id: "REVOKED", label: "Revoke" },
    { id: "MODIFIED", label: "Modify" },
];
