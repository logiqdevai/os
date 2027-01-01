/**
 * Import targets per record type (02 §22). `kind` drives parsing:
 *  - text/email/url/int/number/date/enum: the column value itself
 *  - owner: a member's email → owner_membership_id
 *  - company: a company name → company_id (looked up; never created implicitly)
 *  - lead_source / lifecycle_stage / lead_status / stage / pipeline: an option name → its id
 *  - full_name: split into first_name + last_name (contacts)
 */
export type ImportFieldKind = 'text' | 'email' | 'url' | 'int' | 'number' | 'date' | 'enum' | 'owner' | 'company' | 'lead_source' | 'lifecycle_stage' | 'lead_status' | 'deal_type' | 'stage' | 'pipeline' | 'full_name';

export interface ImportField {
    key: string;
    label: string;
    kind: ImportFieldKind;
    required?: boolean;
    /** Header names that map to this field automatically (lower-case, spaces/underscores ignored). */
    aliases?: string[];
    enum?: string[];
    max?: number;
    /** Money: dropped without crm.financials.read. */
    money?: boolean;
}

export type ImportEntity = 'CRM_COMPANY' | 'CRM_CONTACT' | 'CRM_LEAD' | 'CRM_DEAL';
