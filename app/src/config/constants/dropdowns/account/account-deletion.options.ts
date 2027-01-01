import type { DropdownOption } from "@/lib/dropdown-option-label.utils";
import type { AccountDeletionReason } from "@/features/session/interfaces/session.interfaces";

/** Reasons offered when deleting an account (01 §127). Several can be picked; "Other" asks for free text. */
export const AccountDeletionReasonOptions: DropdownOption<AccountDeletionReason>[] = [
    { id: "NOT_USING_ANYMORE", label: "I don't use it anymore" },
    { id: "MISSING_FEATURES", label: "It's missing features I need" },
    { id: "TOO_EXPENSIVE", label: "It's too expensive" },
    { id: "TOO_HARD_TO_USE", label: "It's too hard to use" },
    { id: "SWITCHING_TO_ANOTHER_TOOL", label: "I'm switching to another tool" },
    { id: "PRIVACY_CONCERNS", label: "Privacy or security concerns" },
    { id: "DUPLICATE_ACCOUNT", label: "I have another account" },
    { id: "BUSINESS_CLOSED", label: "My business closed" },
    { id: "OTHER", label: "Other" },
];

/** What deleting the account does to each organization of the user. */
export const AccountDeletionOutcomeOptions: DropdownOption<"removed" | "left" | "blocked">[] = [
    { id: "removed", label: "Removed with all its data and files" },
    { id: "left", label: "You leave it" },
    { id: "blocked", label: "You are its only owner" },
];
