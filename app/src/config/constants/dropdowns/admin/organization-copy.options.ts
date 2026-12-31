import type { DropdownOption } from "@/lib/dropdown-option-label.utils";
import type { CopyCategoryKey, OrganizationCopyStatus } from "@/features/admin/organizations/interfaces/organizations.interfaces";

export interface CopyCategoryOption extends DropdownOption<CopyCategoryKey> {
    description: string;
    /** Categories its records link to; offered along with it (01 §149). */
    suggests?: CopyCategoryKey[];
}

/** 01 §149 — categories of "Copy from an existing organization" (api: organization-copy.categories.ts). */
export const CopyCategoryOptions: CopyCategoryOption[] = [
    { id: "settings", label: "Settings and branding", description: "Profile, regional defaults, logos and colors, numbering, enabled modules, security policy, custom fields, tags and module settings." },
    { id: "structure", label: "Branches, departments and teams", description: "Your branch structure, holidays, departments and teams (without their members)." },
    { id: "roles", label: "Roles and permissions", description: "Custom roles and your changes to the system roles. Copied members get their role back." },
    { id: "members", label: "Members", description: "Everyone is invited again by email and joins when they accept.", suggests: ["roles"] },
    { id: "crm", label: "CRM", description: "Companies, contacts, pipelines and stages, lead sources, statuses and loss reasons." },
    { id: "projects", label: "Projects and tasks", description: "Projects with their plan, project templates, task workflows, labels, cycles and tasks.", suggests: ["crm", "structure"] },
    { id: "templates", label: "Templates", description: "Proposal, contract, project, folder, notification and email templates." },
    { id: "docs", label: "Docs and knowledge pages", description: "Docs spaces, pages, page templates and checklists, and knowledge base articles." },
    { id: "automation", label: "Automation rules", description: "Rules and automation templates. Rules arrive turned off; review and turn them on." },
];

export const CopyStatusOptions: DropdownOption<OrganizationCopyStatus>[] = [
    { id: "QUEUED", label: "Waiting to start" },
    { id: "RUNNING", label: "Copying" },
    { id: "COMPLETED", label: "Copied" },
    { id: "FAILED", label: "Copy failed" },
];
