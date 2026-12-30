import type {
    CustomFormFieldType, CustomFormKind, CustomFormStatus, FormSubmissionStatus, WikiChecklistAssigneeKind, WikiChecklistItemStatus, WikiChecklistKind,
    WikiChecklistRunStatus, WikiPageType, WikiTemplateCategory, WikiPermissionLevel, WikiPrincipalType, WikiSpaceKind, WikiVisibility, WikiPollResultsVisibility,
} from "@/features/docs/interfaces/docs.interfaces";
import type { DropdownOption } from "@/lib/dropdown-option-label.utils";

/** Canonical labels for Business Docs enums (15). */
export const WikiSpaceKindFormOptions: DropdownOption<WikiSpaceKind>[] = [
    { id: "TOPIC", label: "Topic" },
    { id: "DEPARTMENT", label: "Department" },
    { id: "TEAM", label: "Team" },
    { id: "BRANCH", label: "Branch" },
    { id: "PROJECT", label: "Project" },
];
export const WikiSpaceKindFilterOptions: DropdownOption<WikiSpaceKind | "all">[] = [{ id: "all", label: "All kinds" }, ...WikiSpaceKindFormOptions];

export const WikiPageTypeFormOptions: DropdownOption<WikiPageType>[] = [
    { id: "GENERAL", label: "Page" },
    { id: "POLICY", label: "Policy" },
    { id: "PROCEDURE", label: "Procedure" },
    { id: "RUNBOOK", label: "Runbook" },
    { id: "MEETING_NOTES", label: "Meeting notes" },
    { id: "DECISION_RECORD", label: "Decision record" },
    { id: "HANDBOOK_CHAPTER", label: "Handbook chapter" },
    { id: "ONBOARDING_GUIDE", label: "Onboarding guide" },
    { id: "OFFBOARDING_GUIDE", label: "Offboarding guide" },
    { id: "FAQ", label: "FAQ" },
];

/** Template gallery sections (15 §3), in gallery order. */
export const WikiTemplateCategoryFormOptions: DropdownOption<WikiTemplateCategory>[] = [
    { id: "COMPANY", label: "Company" },
    { id: "PROJECTS", label: "Projects" },
    { id: "MEETINGS", label: "Meetings" },
    { id: "ENGINEERING", label: "Engineering" },
    { id: "PRODUCT", label: "Product" },
    { id: "OPERATIONS", label: "Operations" },
    { id: "PEOPLE", label: "People & HR" },
    { id: "SALES", label: "Sales" },
    { id: "MARKETING", label: "Marketing" },
    { id: "PERSONAL", label: "Personal" },
    { id: "OTHER", label: "Other" },
];

export const WikiVisibilityFormOptions: DropdownOption<WikiVisibility>[] = [
    { id: "ORGANIZATION", label: "Everyone in the organization" },
    { id: "BRANCH", label: "A branch" },
    { id: "TEAM", label: "A team" },
    { id: "ROLE", label: "A role" },
    { id: "MEMBERS", label: "Space members only" },
];

/** People kinds first (they auto-start on hire / exit), then work kinds, then Other (own name). */
export const WikiChecklistKindFormOptions: DropdownOption<WikiChecklistKind>[] = [
    { id: "ONBOARDING", label: "Employee onboarding" },
    { id: "OFFBOARDING", label: "Employee offboarding" },
    { id: "CLIENT_ONBOARDING", label: "Client onboarding" },
    { id: "PROJECT_KICKOFF", label: "Project kickoff" },
    { id: "PROJECT_CLOSEOUT", label: "Project closeout" },
    { id: "RELEASE", label: "Release / launch" },
    { id: "QUALITY_CHECK", label: "Quality check" },
    { id: "COMPLIANCE", label: "Compliance" },
    { id: "SECURITY_REVIEW", label: "Security review" },
    { id: "MAINTENANCE", label: "Maintenance" },
    { id: "TRAINING", label: "Training" },
    { id: "EVENT", label: "Event" },
    { id: "OTHER", label: "Other" },
];
export const WikiChecklistKindFilterOptions: DropdownOption<WikiChecklistKind | "all">[] = [{ id: "all", label: "All kinds" }, ...WikiChecklistKindFormOptions];

export const WikiChecklistAssigneeFormOptions: DropdownOption<WikiChecklistAssigneeKind>[] = [
    { id: "SUBJECT", label: "The run's member" },
    { id: "MANAGER", label: "Their manager" },
    { id: "CHECKLIST_OWNER", label: "Checklist owner" },
    { id: "SPECIFIC_MEMBER", label: "A specific member" },
];

export const WikiChecklistRunStatusOptions: DropdownOption<WikiChecklistRunStatus>[] = [
    { id: "NOT_STARTED", label: "Not started" },
    { id: "IN_PROGRESS", label: "In progress" },
    { id: "COMPLETED", label: "Completed" },
    { id: "CANCELLED", label: "Cancelled" },
];
export const WikiChecklistRunStatusFilterOptions: DropdownOption<WikiChecklistRunStatus | "all">[] = [{ id: "all", label: "All statuses" }, ...WikiChecklistRunStatusOptions];

export const WikiChecklistItemStatusOptions: DropdownOption<WikiChecklistItemStatus>[] = [
    { id: "PENDING", label: "To do" },
    { id: "IN_PROGRESS", label: "In progress" },
    { id: "COMPLETED", label: "Done" },
    { id: "SKIPPED", label: "Skipped" },
];

export const CustomFormKindFormOptions: DropdownOption<CustomFormKind>[] = [
    { id: "CUSTOM", label: "Custom" },
    { id: "FEEDBACK_SURVEY", label: "Feedback survey" },
    { id: "CHECK_IN", label: "Check-in" },
    { id: "EQUIPMENT_REQUEST", label: "Equipment request" },
    { id: "INCIDENT_REPORT", label: "Incident report" },
    { id: "COMPLIANCE_ACKNOWLEDGEMENT", label: "Compliance acknowledgement" },
    { id: "EXIT_INTERVIEW", label: "Exit interview" },
];

export const CustomFormStatusOptions: DropdownOption<CustomFormStatus>[] = [
    { id: "DRAFT", label: "Draft" },
    { id: "PUBLISHED", label: "Open" },
    { id: "CLOSED", label: "Closed" },
    { id: "ARCHIVED", label: "Archived" },
];
export const CustomFormStatusFilterOptions: DropdownOption<CustomFormStatus | "all">[] = [{ id: "all", label: "All statuses" }, ...CustomFormStatusOptions];

export const CustomFormFieldTypeOptions: DropdownOption<CustomFormFieldType>[] = [
    { id: "SHORT_TEXT", label: "Short text" },
    { id: "LONG_TEXT", label: "Long text" },
    { id: "NUMBER", label: "Number" },
    { id: "EMAIL", label: "Email" },
    { id: "SINGLE_CHOICE", label: "Single choice" },
    { id: "MULTI_CHOICE", label: "Multiple choice" },
    { id: "CHECKBOX", label: "Checkbox" },
    { id: "SCALE", label: "Scale" },
    { id: "DATE", label: "Date" },
    { id: "FILE_UPLOAD", label: "File upload" },
    { id: "SIGNATURE", label: "Signature" },
    { id: "SECTION", label: "Section heading" },
    { id: "PAGE_BREAK", label: "Step break" },
    { id: "DIVIDER", label: "Separator" },
];

export const FormSubmissionStatusOptions: DropdownOption<FormSubmissionStatus>[] = [
    { id: "DRAFT", label: "Draft" },
    { id: "SUBMITTED", label: "Submitted" },
    { id: "UNDER_REVIEW", label: "Under review" },
    { id: "REVIEWED", label: "Reviewed" },
    { id: "REJECTED", label: "Rejected" },
];

export const WikiPermissionLevelFormOptions: DropdownOption<WikiPermissionLevel>[] = [
    { id: "VIEW", label: "Can view" },
    { id: "COMMENT", label: "Can comment" },
    { id: "EDIT", label: "Can edit" },
    { id: "MANAGE", label: "Can manage" },
];

export const WikiPrincipalTypeFormOptions: DropdownOption<WikiPrincipalType>[] = [
    { id: "MEMBERSHIP", label: "Member" },
    { id: "TEAM", label: "Team" },
    { id: "DEPARTMENT", label: "Department" },
    { id: "BRANCH", label: "Branch" },
    { id: "ROLE", label: "Role" },
];

/** Page access mode in the permissions panel: everyone, or only the people listed. */
export const WikiAccessModeOptions: DropdownOption<"ORGANIZATION" | "RESTRICTED">[] = [
    { id: "ORGANIZATION", label: "Everyone who can open the space" },
    { id: "RESTRICTED", label: "Only the people and groups below" },
];

export const DocsAnalyticsPeriodOptions: DropdownOption<string>[] = [
    { id: "7", label: "Last 7 days" },
    { id: "30", label: "Last 30 days" },
    { id: "90", label: "Last 90 days" },
];

export const DocsExportScopeOptions: DropdownOption<"PAGE" | "SUBTREE" | "SPACE">[] = [
    { id: "PAGE", label: "This page only" },
    { id: "SUBTREE", label: "This page and its sub-pages" },
    { id: "SPACE", label: "The whole space" },
];

/** 15 §5b — when voters see a poll's counts. */
export const WikiPollResultsVisibilityOptions: DropdownOption<WikiPollResultsVisibility>[] = [
    { id: "ALWAYS", label: "Always" },
    { id: "AFTER_VOTE", label: "After voting" },
    { id: "AFTER_CLOSE", label: "When it closes" },
];
export const WikiPollStatusFilterOptions: DropdownOption<"all" | "OPEN" | "CLOSED">[] = [
    { id: "all", label: "All polls" },
    { id: "OPEN", label: "Open" },
    { id: "CLOSED", label: "Closed" },
];

/** Active / Archived toggle on the spaces, templates, checklists and polls lists (`?archived=true`). */
export const DocsArchivedFilterOptions: DropdownOption<"active" | "archived">[] = [
    { id: "active", label: "Active" },
    { id: "archived", label: "Archived" },
];
