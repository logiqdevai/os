
export type PortalFeature = "projects" | "requests" | "conversations" | "documents" | "proposals" | "contracts" | "billing" | "knowledge";

export interface PortalMembershipOption {
    id: string;
    organization: { id: string; display_name: string; logo_url: string | null; slug: string };
    company: { id: string; name: string } | null;
    role: string | null;
    last_active_at: string | null;
}

export interface PortalOrganization {
    id: string;
    display_name: string;
    slug: string;
    default_currency: string;
    legal_name: string;
    website: string | null;
    contact_email: string | null;
    contact_phone: string | null;
    /** ISO 3166-1 alpha-2. */
    country: string | null;
    address: { line1?: string; line2?: string; postal_code?: string; city?: string; region?: string } | null;
    tax_identifiers: { vat_number?: string; registration_number?: string } | null;
}

/** Resolved portal branding: the agency's /admin/branding (when "Use in the client portal" is on) plus portal overrides. */
export interface PortalBranding {
    portal_name: string | null;
    logo_url: string | null;
    logo_dark_url: string | null;
    primary_color: string | null;
    accent_color: string | null;
    footer_text: string | null;
}

export interface PortalSession {
    user: { id: string; email: string; display_name: string | null; first_name: string | null; last_name: string | null; profile_photo_url: string | null } | null;
    membership_id: string;
    /** The agency's public details (from /admin/profile), shown in the portal footer. */
    organization: PortalOrganization | null;
    branding: PortalBranding;
    company: { id: string; name: string; website: string | null } | null;
    role: { id: string; name: string; slug: string } | null;
    permissions: string[];
    features: Record<PortalFeature, boolean>;
    welcome_message: string | null;
    support_email: string | null;
    profile_changes_require_approval: boolean;
}

export interface PublicPerson {
    id: string;
    display_name: string | null;
    first_name: string | null;
    last_name: string | null;
    profile_photo_url: string | null;
}

export interface PortalProject {
    id: string;
    name: string;
    code: string | null;
    description: string | null;
    health: string;
    progress_percent: number;
    planned_start: string | null;
    target_completion: string | null;
    customer_deadline: string | null;
    completed_at: string | null;
    status: { name: string; category: string; color: string | null } | null;
    approvals_waiting?: number;
}

export interface PortalDeliverable {
    id: string;
    name: string;
    description: string | null;
    status: string;
    due_date: string | null;
    submitted_at: string | null;
    accepted_at: string | null;
    approval_mode: "ANY_ONE" | "ALL";
    project?: { id: string; name: string };
    /** Latest first. `reviewer_user` is the portal user who decided (null when the agency recorded it). */
    reviews: { decision: string; comment: string | null; decided_at: string; reviewer_user: { id: string; first_name: string | null; last_name: string | null; display_name: string | null } | null }[];
    you_can_decide?: boolean;
}

export interface PortalProjectDetail extends PortalProject {
    milestones: { id: string; name: string; description: string | null; status: string; planned_date: string | null; actual_date: string | null; progress_percent: number; completed_at: string | null }[];
    deliverables: PortalDeliverable[];
    status_updates: { id: string; summary: string; completed_work: string | null; current_work: string | null; upcoming_work: string | null; progress_percent: number | null; health: string | null; required_actions: string | null; published_at: string }[];
    tasks: { id: string; title: string; due_date: string | null; completed_at: string | null; status: { name: string; category: string } | null }[];
    members: { role_label: string | null; membership: { id: string; user: PublicPerson } }[];
    can_approve: boolean;
}

export interface PortalRequestStatus {
    label: string;
    category: "NEW" | "OPEN" | "PENDING_CUSTOMER" | "ON_HOLD" | "RESOLVED" | "CLOSED";
    color: string | null;
}

export interface PortalRequest {
    id: string;
    reference: string;
    subject: string;
    type: string;
    priority: "LOW" | "NORMAL" | "HIGH" | "URGENT";
    created_at: string;
    updated_at: string;
    resolved_at: string | null;
    requester_name: string | null;
    status: PortalRequestStatus | null;
    project: { id: string; name: string } | null;
    assigned: boolean;
}

export interface PortalMessage {
    id: string;
    kind: "CUSTOMER" | "AGENT" | "AI_AGENT";
    body: string;
    created_at: string;
    author: { id: string; user: PublicPerson } | null;
    author_user: PublicPerson | null;
    author_name: string | null;
    mine: boolean;
}

export interface PortalRequestDetail extends PortalRequest {
    description: string | null;
    requester_user: PublicPerson | null;
    messages: PortalMessage[];
    linked_work: { title: string; completed_at: string | null; status: { name: string; category: string } | null }[];
    can_edit: boolean;
    can_reply: boolean;
    rating: { submitted: boolean; rating: number | null; comment: string | null; can_rate: boolean } | null;
}

export interface PortalConversation {
    id: string;
    subject: string | null;
    status: "OPEN" | "RESOLVED";
    channel_type: string;
    created_at: string;
    last_message_at: string | null;
    ticket: { id: string; reference: string } | null;
    last_message: { body: string; kind: string; created_at: string } | null;
    unread: boolean;
}

export interface PortalConversationDetail {
    id: string;
    subject: string | null;
    status: "OPEN" | "RESOLVED";
    created_at: string;
    ticket: { id: string; reference: string } | null;
    messages: PortalMessage[];
}

export interface PortalDocument {
    id: string;
    title: string | null;
    filename: string;
    mimetype: string | null;
    size: number | null;
    url: string | null;
    created_at: string;
    uploaded_via_portal?: boolean;
    project: { id: string; name: string } | null;
}

export interface PortalNotificationTopic {
    module: string;
    label: string;
    description: string;
    enabled: boolean;
}

export type PortalDigestFrequency = "IMMEDIATE" | "HOURLY" | "DAILY" | "WEEKLY";

/** GET /portal/notification-preferences (14 tables, recipient = the portal membership). */
export interface PortalNotificationPreferences {
    email_enabled: boolean;
    in_app_enabled: boolean;
    digest_frequency: PortalDigestFrequency;
    email_available: boolean;
    topics: PortalNotificationTopic[];
}

export interface PortalNotificationPreferencesDto {
    email_enabled?: boolean;
    in_app_enabled?: boolean;
    digest_frequency?: PortalDigestFrequency;
    topics?: { module: string; enabled: boolean }[];
}

export interface PortalProposal {
    id: string;
    number: string;
    title: string;
    status: string;
    currency: string;
    gross_total: string;
    valid_until: string | null;
    sent_at: string | null;
    accepted_at: string | null;
    can_accept: boolean;
}

export interface PortalContract {
    id: string;
    number: string;
    title: string;
    status: string;
    currency: string | null;
    total_value: string | null;
    start_date: string | null;
    end_date: string | null;
    signature_date: string | null;
    awaiting_signature: boolean;
}

/** One contract as the customer reads it: the text of the version shared with them (04 §24, §61). */
export interface PortalContractDetail extends PortalContract {
    renewal_date: string | null;
    effective_date: string | null;
    language: string;
    type: { name: string } | null;
    parties: { party_type: string; legal_name: string; vat_number: string | null; registration_number: string | null }[];
    version: { id: string; label: string; status: string; signed_at: string | null } | null;
    sections: { key: string; title: string; body: string | null; is_appendix: boolean }[];
    can_sign: boolean;
    can_download: boolean;
}

export interface PortalInvoice {
    id: string;
    number: string;
    status: string;
    currency: string;
    issue_date: string | null;
    due_date: string | null;
    total: string;
    amount_paid: string;
    amount_due: string;
    paid_at: string | null;
    project: { id: string; name: string } | null;
    pay_url: string | null;
}

export interface PortalDashboard {
    projects: { items: PortalProject[]; total: number } | null;
    approvals: { items: PortalDeliverable[]; total: number } | null;
    requests: { items: PortalRequest[]; total: number } | null;
    invoices: { items: PortalInvoice[]; total: number; outstanding: { currency: string; amount_due: string | null; count: number }[] } | null;
    documents: { items: PortalDocument[]; total: number } | null;
    conversations: { items: PortalConversation[]; unread: number } | null;
    announcements: { id: string; status: string; body: string; created_at: string; incident: { title: string; severity: string; status: string } }[];
}

export interface HelpArticle {
    id: string;
    title: string;
    slug: string;
    summary: string | null;
    is_faq: boolean;
    updated_at: string;
    category: { id: string; name: string; slug: string } | null;
    body?: string;
    related?: { id: string; title: string; slug: string }[];
}

export interface HelpHome {
    organization: { display_name: string; slug: string; logo_url: string | null };
    categories: { id: string; name: string; slug: string; description: string | null; _count: { articles: number } }[];
    faqs: HelpArticle[];
    popular: HelpArticle[];
}

export type PortalProfileChangeTarget = "COMPANY" | "CONTACT" | "BILLING_PROFILE";

export interface PortalAddress {
    line1?: string;
    line2?: string;
    postal_code?: string;
    city?: string;
    region?: string;
    /** ISO 3166-1 alpha-2. */
    country?: string;
}

/** The company's billing details (08 "Customer Billing"), the same ones the agency sees on /billing/customers/:id. */
export interface PortalBillingDetails {
    id: string;
    legal_name: string;
    billing_email: string | null;
    vat_number: string | null;
    tax_id: string | null;
    billing_address: PortalAddress | null;
    currency: string;
}

export interface PortalCompany {
    company: { id: string; name: string; legal_name: string | null; website: string | null; email: string | null; phone: string | null; vat_number: string | null; tax_id: string | null; registration_number: string | null };
    /** null until the agency (or an approved change) creates the billing profile. */
    billing: PortalBillingDetails | null;
    contacts: { id: string; first_name: string; last_name: string | null; job_title: string | null; email: string | null; phone: string | null; mobile: string | null }[];
    pending_changes: { id: string; target: PortalProfileChangeTarget; contact_id: string | null; changes: Record<string, { from: unknown; to: unknown }>; created_at: string }[];
    can_edit: boolean;
}

export interface PortalTeam {
    members: { id: string; status: string; joined_at: string; last_active_at: string | null; is_me: boolean; user: PublicPerson & { email: string }; role: { id: string; name: string; slug: string } | null }[];
    invitations: { id: string; email: string; status: string; expires_at: string; role: { id: string; name: string } | null }[];
    roles: { id: string; name: string; slug: string; description: string | null; permissions: string[] }[];
    can_manage: boolean;
}

/** A message the client sent that the server has not confirmed yet (kept outside the refetched portal queries). */
export type OutgoingPortalMessage = PortalMessage & { local_state: "sending" | "failed" };

/** Items waiting for the customer per navigation section (GET /portal/attention); `null` = section off or no access. */
export interface PortalAttentionCounts {
    approvals: number | null;
    requests: number | null;
    messages: number | null;
    agreements: number | null;
    billing: number | null;
}
