import type { LucideIcon } from "lucide-react";
import {
    Briefcase, CalendarClock, ClipboardList, FilePenLine, FileText, FolderKanban, FolderOpen, Handshake, Headset,
    KeyRound, LayoutDashboard, LibraryBig, ListTodo, Megaphone, MessagesSquare, NotebookText, PenTool, Radio, Receipt,
    Shapes, Sparkles, Timer, UsersRound, Video, Wallet, Workflow,
} from "lucide-react";

/** A market product our module replaces. `logo` is a file under `app/public/brand-logos/`. */
export interface ReplacedApp {
    name: string;
    logo: string;
}

export interface Replacement {
    key: string;
    /** Our module, as named in the app. */
    module: string;
    /** What it does, in one short line. */
    summary: string;
    icon: LucideIcon;
    replaces: [ReplacedApp, ReplacedApp];
    /** Spec written, not built yet (docs/features). */
    comingSoon?: boolean;
}

export interface ReplacementGroup {
    key: string;
    title: string;
    blurb: string;
    items: Replacement[];
}

const logo = (file: string) => `/brand-logos/${file}`;

/**
 * Source: docs/Market_Alternatives_Pricing.md (26 kinds of apps, two well-known products each).
 * Keep both in step when a module is added or a planned one ships.
 */
export const REPLACEMENT_GROUPS: ReplacementGroup[] = [
    {
        key: "communication",
        title: "Talk",
        blurb: "Chat, calls and quick voice, all next to the work they are about.",
        items: [
            { key: "chat", module: "Messaging", summary: "Channels, DMs, threads and end-to-end encrypted conversations.", icon: MessagesSquare, replaces: [{ name: "Slack", logo: logo("slack.svg") }, { name: "Microsoft Teams", logo: logo("teams.png") }] },
            { key: "calls", module: "Calls", summary: "Voice and video calls with screen sharing, right from any channel.", icon: Video, replaces: [{ name: "Zoom", logo: logo("zoom.svg") }, { name: "Google Meet", logo: logo("meet.png") }] },
            { key: "notes", module: "AI call notes", summary: "Transcripts, summaries and suggested tasks after every call.", icon: Sparkles, comingSoon: true, replaces: [{ name: "Otter.ai", logo: logo("otter.png") }, { name: "Fireflies.ai", logo: logo("fireflies.png") }] },
            { key: "ptt", module: "Voice & push-to-talk", summary: "Voice messages and a walkie-talkie button for quick updates.", icon: Radio, replaces: [{ name: "Zello", logo: logo("zello.png") }, { name: "Voxer", logo: logo("voxer.jpg") }] },
        ],
    },
    {
        key: "work",
        title: "Plan & deliver",
        blurb: "From the first task to the last hour logged.",
        items: [
            { key: "tasks", module: "Tasks", summary: "Fast issues, cycles, boards and views for every team.", icon: ListTodo, replaces: [{ name: "Linear", logo: logo("linear.jpg") }, { name: "Asana", logo: logo("asana.svg") }] },
            { key: "projects", module: "Projects", summary: "Milestones, risks, deliverables and client-ready status.", icon: FolderKanban, replaces: [{ name: "monday.com", logo: logo("monday.png") }, { name: "Basecamp", logo: logo("basecamp.jpg") }] },
            { key: "time", module: "Time Tracking", summary: "Timers, timesheets, billable hours and rates.", icon: Timer, replaces: [{ name: "Harvest", logo: logo("harvest.png") }, { name: "Toggl Track", logo: logo("toggl.png") }] },
            { key: "calendar", module: "Calendar", summary: "Shared calendars and public booking links.", icon: CalendarClock, replaces: [{ name: "Calendly", logo: logo("calendly.jpg") }, { name: "Cal.com", logo: logo("calcom.png") }] },
        ],
    },
    {
        key: "clients",
        title: "Win & serve clients",
        blurb: "One line from first contact to signed contract and a happy client.",
        items: [
            { key: "crm", module: "CRM", summary: "Leads, companies, deals and pipelines.", icon: Handshake, replaces: [{ name: "HubSpot", logo: logo("hubspot.png") }, { name: "Salesforce", logo: logo("salesforce.svg") }] },
            { key: "proposals", module: "Proposals", summary: "AI-drafted, branded quotes your clients accept online.", icon: FileText, replaces: [{ name: "PandaDoc", logo: logo("pandadoc.png") }, { name: "Proposify", logo: logo("proposify.png") }] },
            { key: "contracts", module: "Contracts", summary: "Templates, approvals and built-in e-signatures.", icon: FilePenLine, replaces: [{ name: "DocuSign", logo: logo("docusign.png") }, { name: "Adobe Acrobat Sign", logo: logo("adobe-sign.png") }] },
            { key: "portal", module: "Client Portal", summary: "Clients follow progress, approve work and pay in one place.", icon: LayoutDashboard, replaces: [{ name: "Assembly (Copilot)", logo: logo("assembly.png") }, { name: "SuiteDash", logo: logo("suitedash.png") }] },
            { key: "campaigns", module: "Campaigns", summary: "Email and SMS campaigns, templates and segments.", icon: Megaphone, replaces: [{ name: "Mailchimp", logo: logo("mailchimp.png") }, { name: "Brevo", logo: logo("brevo.png") }] },
        ],
    },
    {
        key: "money",
        title: "Get paid",
        blurb: "Invoices out, money in, books in order.",
        items: [
            { key: "billing", module: "Billing", summary: "Invoices, subscriptions and online payments.", icon: Receipt, replaces: [{ name: "FreshBooks", logo: logo("freshbooks.png") }, { name: "Chargebee", logo: logo("chargebee.png") }] },
            { key: "books", module: "Income & Expenses", summary: "Expenses with receipt scanning, VAT and profit & loss.", icon: Wallet, replaces: [{ name: "QuickBooks", logo: logo("quickbooks.png") }, { name: "Xero", logo: logo("xero.png") }] },
        ],
    },
    {
        key: "people",
        title: "Grow the team",
        blurb: "Hire, onboard and look after your people.",
        items: [
            { key: "hr", module: "People", summary: "Profiles, leave, attendance, skills and onboarding.", icon: UsersRound, replaces: [{ name: "BambooHR", logo: logo("bamboohr.png") }, { name: "Personio", logo: logo("personio.png") }] },
            { key: "recruiting", module: "Recruitment", summary: "Job posts, applications and AI candidate screening.", icon: Briefcase, comingSoon: true, replaces: [{ name: "Greenhouse", logo: logo("greenhouse.png") }, { name: "Workable", logo: logo("workable.png") }] },
        ],
    },
    {
        key: "knowledge",
        title: "Support & knowledge",
        blurb: "Answers for clients, knowledge for the team, files and secrets kept safe.",
        items: [
            { key: "support", module: "Support", summary: "Shared inbox, tickets, SLAs and live chat.", icon: Headset, replaces: [{ name: "Intercom", logo: logo("intercom.svg") }, { name: "Zendesk", logo: logo("zendesk.jpg") }] },
            { key: "help", module: "Help Center", summary: "Public help articles and per-project knowledge bases.", icon: LibraryBig, replaces: [{ name: "GitBook", logo: logo("gitbook.png") }, { name: "Document360", logo: logo("document360.png") }] },
            { key: "docs", module: "Docs", summary: "Wiki pages, templates and onboarding checklists.", icon: NotebookText, replaces: [{ name: "Notion", logo: logo("notion.png") }, { name: "Confluence", logo: logo("confluence.png") }] },
            { key: "forms", module: "Forms", summary: "Forms with file uploads and public links.", icon: ClipboardList, replaces: [{ name: "Typeform", logo: logo("typeform.png") }, { name: "Google Forms", logo: logo("googleforms.svg") }] },
            { key: "files", module: "Files", summary: "Folders, versions, previews and secure sharing.", icon: FolderOpen, replaces: [{ name: "Dropbox", logo: logo("dropbox.svg") }, { name: "Google Drive", logo: logo("googledrive.png") }] },
            { key: "vault", module: "Vault", summary: "Encrypted logins and keys, shared with the right people.", icon: KeyRound, replaces: [{ name: "1Password", logo: logo("1password.png") }, { name: "Bitwarden", logo: logo("bitwarden.png") }] },
        ],
    },
    {
        key: "build",
        title: "Automate & design",
        blurb: "Let the routine run itself, and sketch the rest.",
        items: [
            { key: "automation", module: "Automations", summary: "Triggers, conditions and actions across every module.", icon: Workflow, replaces: [{ name: "Zapier", logo: logo("zapier.png") }, { name: "Make", logo: logo("make.png") }] },
            { key: "boards", module: "Boards", summary: "Whiteboards and diagrams your team edits together.", icon: Shapes, replaces: [{ name: "Miro", logo: logo("miro.png") }, { name: "Lucidchart", logo: logo("lucidchart.svg") }] },
            { key: "design", module: "Design", summary: "UI design files with components, right next to the project.", icon: PenTool, replaces: [{ name: "Figma", logo: logo("figma.png") }, { name: "Sketch", logo: logo("sketch.png") }] },
        ],
    },
];

export const ALL_REPLACEMENTS = REPLACEMENT_GROUPS.flatMap((g) => g.items);
export const ALL_REPLACED_APPS = ALL_REPLACEMENTS.flatMap((r) => r.replaces);
