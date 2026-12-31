import type { LucideIcon } from "lucide-react";
import { Bot, FileSignature, HardDrive, Megaphone, PhoneCall, Repeat, UserSearch, Workflow } from "lucide-react";

/**
 * Plans, limits and add-ons shown on the hidden /pricing page. Proposal, not a live catalog: source is the doc
 * "Logiqdev OS pricing plans and billing features" (linked from docs/features/01 §56 and §105). When the plan catalog
 * exists in the API (01 §56 entitlements), this page should read it instead of these constants.
 */

export type PlanKey = "free" | "starter" | "pro" | "enterprise";
export type BillingCycle = "yearly" | "monthly";

export interface Plan {
    key: PlanKey;
    name: string;
    tagline: string;
    /** EUR per internal user per month; null = custom price. */
    price: { yearly: number; monthly: number } | null;
    /** Fixed price label instead of a per-user price (Free). */
    priceLabel?: string;
    seatsNote: string;
    cta: string;
    highlighted?: boolean;
    /** Short line above the feature list, e.g. "Everything in Starter, plus". */
    includesFrom?: string;
    features: string[];
}

export const PLANS: Plan[] = [
    {
        key: "free",
        name: "Free",
        tagline: "For freelancers and very small teams getting started.",
        price: null,
        priceLabel: "€0",
        seatsNote: "Up to 2 users, forever",
        cta: "Start for free",
        features: [
            "CRM, Proposals, Projects, Tasks",
            "Time tracking, Calendar, Docs, Messaging",
            "Customer portal for 2 clients",
            "2 GB storage",
            "100 automation runs a month",
            "AI with your own key",
        ],
    },
    {
        key: "starter",
        name: "Starter",
        tagline: "One workflow from deal to invoice.",
        price: { yearly: 15, monthly: 18 },
        seatsNote: "per user / month",
        cta: "Start 14-day trial",
        includesFrom: "Everything in Free, plus",
        features: [
            "Contracts with e-signature",
            "Invoices, subscriptions and Stripe payments",
            "Income & expenses, Documents",
            "Portal for unlimited clients",
            "Support inbox and tickets",
            "50 GB storage · 1,000 runs a month",
            "No Logiqdev branding",
        ],
    },
    {
        key: "pro",
        name: "Pro",
        tagline: "Run the whole agency in one place.",
        price: { yearly: 29, monthly: 35 },
        seatsNote: "per user / month",
        cta: "Start 14-day trial",
        highlighted: true,
        includesFrom: "Everything in Starter, plus",
        features: [
            "People: leave, attendance, performance",
            "Email & SMS campaigns, Boards",
            "Automation builder with AI agents",
            "Support AI agent and forecasting",
            "Custom roles, full API, webhooks, MCP",
            "Portal on your own domain · 3 branches",
            "250 GB storage · 10,000 runs a month",
        ],
    },
    {
        key: "enterprise",
        name: "Enterprise",
        tagline: "For agencies with compliance and IT needs.",
        price: null,
        priceLabel: "Custom",
        seatsNote: "From about 25 users",
        cta: "Talk to us",
        includesFrom: "Everything in Pro, plus",
        features: [
            "SSO (SAML / OIDC) and SCIM",
            "Access reviews and legal holds",
            "Retention policies and audit export",
            "Unlimited branches, service accounts",
            "Custom limits and invoice billing",
            "SLA and assisted data migration",
        ],
    },
];

/** Included in every plan, Free too. Security is never a paid extra. */
export const ALWAYS_INCLUDED = [
    "End-to-end encrypted messaging",
    "Two-factor login and session control",
    "Roles, permissions and audit log",
    "Customer portal users are always free",
    "Bring your own AI key at no extra cost",
    "Trash and archive for every app",
    "Light and dark themes, phone and desktop",
    "Help guide and AI assistant",
];

/** Cell in the comparison table: true = included, false = not, string = a value. */
export type Cell = boolean | string;

export interface ComparisonRow {
    label: string;
    hint?: string;
    values: Record<PlanKey, Cell>;
}

export interface ComparisonGroup {
    title: string;
    rows: ComparisonRow[];
}

const all = (v: Cell): Record<PlanKey, Cell> => ({ free: v, starter: v, pro: v, enterprise: v });
const from = (plan: PlanKey): Record<PlanKey, Cell> => {
    const order: PlanKey[] = ["free", "starter", "pro", "enterprise"];
    const i = order.indexOf(plan);
    return Object.fromEntries(order.map((k, j) => [k, j >= i])) as Record<PlanKey, Cell>;
};

export const COMPARISON: ComparisonGroup[] = [
    {
        title: "Apps",
        rows: [
            { label: "CRM, Proposals, Projects, Tasks", values: all(true) },
            { label: "Time tracking, Calendar, Docs", values: all(true) },
            { label: "Messaging and calls", values: all(true) },
            { label: "Contracts and e-signature", values: from("starter") },
            { label: "Invoices, subscriptions, payments", values: from("starter") },
            { label: "Income & expenses, Documents", values: from("starter") },
            { label: "Support inbox and tickets", values: from("starter") },
            { label: "People (HR)", values: from("pro") },
            { label: "Email & SMS campaigns", values: from("pro") },
            { label: "Boards (whiteboard and design)", values: from("pro") },
        ],
    },
    {
        title: "Limits",
        rows: [
            { label: "Users", values: { free: "2", starter: "Per user", pro: "Per user", enterprise: "Per user" } },
            { label: "Portal clients", hint: "Clients never count as users", values: { free: "2", starter: "Unlimited", pro: "Unlimited", enterprise: "Unlimited" } },
            { label: "Storage", values: { free: "2 GB", starter: "50 GB", pro: "250 GB", enterprise: "Custom" } },
            { label: "Automation runs / month", values: { free: "100", starter: "1,000", pro: "10,000", enterprise: "Custom" } },
            { label: "Campaign emails / month", values: { free: false, starter: false, pro: "10,000", enterprise: "Custom" } },
            { label: "E-signatures / month", values: { free: false, starter: "50", pro: "Unlimited", enterprise: "Unlimited" } },
            { label: "Call minutes / month", values: { free: "300", starter: "1,000", pro: "5,000", enterprise: "Custom" } },
            { label: "Branches", values: { free: "1", starter: "1", pro: "3", enterprise: "Unlimited" } },
            { label: "API requests / day", values: { free: "1,000", starter: "10,000", pro: "100,000", enterprise: "Custom" } },
        ],
    },
    {
        title: "Platform",
        rows: [
            { label: "Custom fields and templates", values: from("starter") },
            { label: "Remove Logiqdev branding", values: from("starter") },
            { label: "Custom roles", values: from("pro") },
            { label: "Automation AI agents", values: from("pro") },
            { label: "Support AI agent", values: from("pro") },
            { label: "Webhooks and full API / MCP", hint: "Read-only API on Free and Starter", values: from("pro") },
            { label: "Portal on your own domain", values: from("pro") },
            { label: "Audit log history", values: { free: "30 days", starter: "90 days", pro: "1 year", enterprise: "Custom" } },
        ],
    },
    {
        title: "Security & compliance",
        rows: [
            { label: "End-to-end encrypted messaging", values: all(true) },
            { label: "Two-factor login", values: all(true) },
            { label: "SSO (SAML / OIDC)", values: from("enterprise") },
            { label: "SCIM provisioning", values: from("enterprise") },
            { label: "Access reviews", values: from("enterprise") },
            { label: "Retention policies and legal holds", values: from("enterprise") },
            { label: "Service accounts", values: from("enterprise") },
            { label: "SLA", values: from("enterprise") },
        ],
    },
];

export interface AddOn {
    name: string;
    description: string;
    price: string;
    icon: LucideIcon;
}

export const ADD_ONS: AddOn[] = [
    { name: "AI credits", description: "Use our AI key instead of your own. Pay only for what you use.", price: "€10 / 1,000 credits", icon: Bot },
    { name: "Extra storage", description: "Another 100 GB for files, contracts and attachments.", price: "€5 / month", icon: HardDrive },
    { name: "Automation runs", description: "Another 10,000 automation runs every month.", price: "€10 / month", icon: Workflow },
    { name: "Campaign volume", description: "More campaign emails, and SMS packs for any plan.", price: "From €10", icon: Megaphone },
    { name: "Call minutes", description: "Another 5,000 voice and video call minutes a month.", price: "From €10", icon: PhoneCall },
    { name: "Greek invoicing", description: "Legal invoices through Elorus, sent to myDATA.", price: "€10 / month", icon: FileSignature },
    { name: "Recruitment", description: "Job posts, candidates, AI CV screening and hiring.", price: "€5 / user / month", icon: UserSearch },
    { name: "Assisted migration", description: "We move your data from Slack, Linear, Notion and more.", price: "One-off", icon: Repeat },
];

/** Separate-apps cost from docs/Market_Alternatives_Pricing.md (USD, yearly billing, checked 2026-12-30). */
export const STACK_COMPARISON = [
    { team: 5, stackUsd: 1626 },
    { team: 10, stackUsd: 2473 },
];

export const FAQS = [
    {
        q: "Who counts as a user?",
        a: "Only people on your own team. Clients who sign in to your customer portal, guests and service accounts are never charged.",
    },
    {
        q: "Do I need my own AI key?",
        a: "No, but you can use one. With your own OpenAI or Anthropic key, AI features cost you nothing extra. If you would rather not manage a key, buy AI credits and we supply it.",
    },
    {
        q: "What happens when the trial ends?",
        a: "Every new workspace gets 14 days of Pro. When it ends you choose a plan, or the workspace moves to Free. Nothing is deleted.",
    },
    {
        q: "What if I downgrade or reach a limit?",
        a: "Your data stays. Apps outside your plan become read-only, and a full limit only blocks new items until you upgrade or add more.",
    },
    {
        q: "Can I pay monthly?",
        a: "Yes. Monthly billing is the list price; yearly billing gives you two months free.",
    },
    {
        q: "Are prices with VAT?",
        a: "Prices are in euros and do not include VAT. Businesses in the EU with a VAT number are billed with reverse charge.",
    },
];
