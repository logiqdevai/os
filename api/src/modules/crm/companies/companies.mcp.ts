import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { CrmCompaniesService } from './companies.service';
import { CreateCompanySchema, UpdateCompanySchema } from './dto/company.dto';
import { CompanyDuplicatesQuerySchema, CompanyQuerySchema, LookupQuerySchema } from './dto/company-query.schema';

@Injectable()
export class CrmCompaniesMcp implements OnModuleInit {
    constructor(private readonly registry: McpRegistry, private readonly companies: CrmCompaniesService) { }

    onModuleInit() {
        const base = { module: ModuleKey.CRM, resource_type: 'crm_company' };
        this.registry.registerMany([
            {
                ...base, name: 'crm_companies_list', permission: 'crm.companies.read',
                description: 'List CRM companies (search by name/website/email; filter by type PROSPECT|CUSTOMER|PARTNER|VENDOR|OTHER, owner "me", lifecycle stage, team, branch, country).',
                input: CompanyQuerySchema,
                handler: (ctx, args) => this.companies.findAll(ctx, args),
            },
            {
                ...base, name: 'crm_companies_get', permission: 'crm.companies.read',
                description: 'Get one company with owner, lifecycle, tags and a Customer 360 summary (deal counts, values, last activity).',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.companies.findOne(ctx, args.id),
            },
            {
                ...base, name: 'crm_companies_create', permission: 'crm.companies.create',
                description: 'Create a company. Fails with possible_duplicates when the name or domain exists unless allow_duplicate is true.',
                input: CreateCompanySchema,
                handler: (ctx, args) => this.companies.create(ctx, args),
            },
            {
                ...base, name: 'crm_companies_update', permission: 'crm.companies.update',
                description: 'Update company fields by id (owner changes also need crm.companies.assign).',
                input: UpdateCompanySchema,
                handler: (ctx, { id, ...dto }) => this.companies.update(ctx, id, dto),
            },
            {
                ...base, name: 'crm_companies_assign', permission: 'crm.companies.assign',
                description: 'Change the owner of a company.',
                input: z.object({ id: z.string().uuid(), owner_membership_id: z.string().uuid() }),
                handler: (ctx, args) => this.companies.assign(ctx, args.id, args.owner_membership_id),
            },
            {
                ...base, name: 'crm_companies_archive', permission: 'crm.companies.archive', sensitive: true,
                description: 'Archive a company (hidden from lists and pickers; can be restored).',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.companies.archive(ctx, args.id),
            },
            {
                ...base, name: 'crm_companies_restore', permission: 'crm.companies.archive', sensitive: true,
                description: 'Restore an archived company (back in lists and pickers).',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.companies.restore(ctx, args.id),
            },
            {
                ...base, name: 'crm_companies_lookup', permission: 'crm.companies.read',
                description: 'Quick company picker: up to limit (default 20) active companies matching search (name or website), optionally restricted to type; returns id, name, type, website, country, currency.',
                input: LookupQuerySchema.omit({ company_id: true }),
                handler: (ctx, args) => this.companies.search(ctx, args),
            },
            {
                ...base, name: 'crm_companies_duplicates_search', permission: 'crm.companies.create', any_permissions: ['crm.companies.update'],
                description: 'Up to five companies that may be the same as one you are about to create or edit: same name, or same website/email domain (free-mail ignored). exclude_id leaves out the company being edited.',
                input: CompanyDuplicatesQuerySchema,
                handler: (ctx, args) => this.companies.findDuplicates(ctx, args),
            },
            {
                ...base, name: 'crm_companies_export', permission: 'crm.companies.export', sensitive: true, read_only: true,
                description: 'Export the companies matching the crm_companies_list filters as CSV text: returns { filename, content, count }.',
                input: CompanyQuerySchema,
                handler: (ctx, args) => this.companies.export(ctx, args),
            },
            {
                ...base, name: 'crm_companies_delete', permission: 'crm.companies.delete', sensitive: true,
                description: 'Move a company to the CRM trash; it can be restored from the trash (crm_trash_restore) until purge_at.',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.companies.remove(ctx, args.id),
            },
        ]);
    }
}
