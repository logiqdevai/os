import { z } from 'zod';
import { CrmCompanyType } from 'generated/prisma';
import { BaseListQuerySchema, boolish, csv } from '@/shared/utils/pagination/pagination.utils';

export const CompanyQuerySchema = BaseListQuerySchema.extend({
    type: csv(z.nativeEnum(CrmCompanyType)).meta({ description: 'Only these company types, comma-separated.', example: 'CUSTOMER,PROSPECT' }),
    lifecycle_stage_id: z.string().uuid().optional().describe('Only companies in this lifecycle stage.'),
    /** membership id, `me` or `unassigned` */
    owner: z.string().optional().describe('`me` for your own companies, `unassigned` for companies without an owner, or a membership ID.'),
    team_id: z.string().uuid().optional().describe('Only companies of this team.'),
    branch_id: z.string().uuid().optional().describe('Only companies related to this branch.'),
    country: z.string().max(2).optional().meta({ description: 'Only companies in this country (ISO 3166-1 alpha-2).', example: 'GR' }),
    tag_id: z.string().uuid().optional().describe('Only companies carrying this tag.'),
    /** Custom-field filter (02 §26): records whose value of field `cf_key` contains `cf_value`. */
    cf_key: z.string().max(50).optional().describe('Custom field key to filter on; use with `cf_value`.'),
    cf_value: z.string().max(200).optional().describe('Only companies whose value of the `cf_key` custom field contains this text.'),
    archived: boolish.describe('`true` lists only archived companies; otherwise archived companies are left out.'),
});
export type CompanyQuery = z.infer<typeof CompanyQuerySchema>;

/** Query of GET /crm/companies/duplicates. */
export const CompanyDuplicatesQuerySchema = z.object({
    name: z.string().optional().describe('Company name to compare.'),
    website: z.string().optional().describe('Website whose domain to compare.'),
    email: z.string().optional().describe('Email whose domain to compare.'),
    exclude_id: z.string().uuid().optional().describe('Company to leave out (the one being edited).'),
});

export const LookupQuerySchema = z.object({
    search: z.string().trim().optional().describe('Case-insensitive match on name or website (contacts: name or email).'),
    limit: z.coerce.number().int().min(1).max(50).optional().default(20).describe('Maximum number of results (1–50, default 20).'),
    /** Restrict contacts to one company. */
    company_id: z.string().uuid().optional().describe('Contact lookup only: restrict to contacts of this company.'),
    type: csv(z.nativeEnum(CrmCompanyType)).meta({ description: 'Company lookup only: restrict to these company types, comma-separated.', example: 'CUSTOMER' }),
});
export type LookupQuery = z.infer<typeof LookupQuerySchema>;
