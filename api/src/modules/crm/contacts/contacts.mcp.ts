import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { CrmContactsService } from './contacts.service';
import { ContactDuplicatesQuerySchema, ContactQuerySchema, CreateContactSchema, UpdateContactSchema } from './dto/contact.dto';
import { LookupQuerySchema } from '../companies/dto/company-query.schema';

@Injectable()
export class CrmContactsMcp implements OnModuleInit {
    constructor(private readonly registry: McpRegistry, private readonly contacts: CrmContactsService) { }

    onModuleInit() {
        const base = { module: ModuleKey.CRM, resource_type: 'crm_contact' };
        this.registry.registerMany([
            {
                ...base, name: 'crm_contacts_list', permission: 'crm.contacts.read',
                description: 'List CRM contacts (search by name/email/company; filter by company_id, role, owner "me").',
                input: ContactQuerySchema,
                handler: (ctx, args) => this.contacts.findAll(ctx, args),
            },
            {
                ...base, name: 'crm_contacts_get', permission: 'crm.contacts.read',
                description: 'Get one contact with company, owner and tags.',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.contacts.findOne(ctx, args.id),
            },
            {
                ...base, name: 'crm_contacts_create', permission: 'crm.contacts.create',
                description: 'Create a contact. Fails with possible_duplicates when the email exists unless allow_duplicate is true.',
                input: CreateContactSchema,
                handler: (ctx, args) => this.contacts.create(ctx, args),
            },
            {
                ...base, name: 'crm_contacts_update', permission: 'crm.contacts.update',
                description: 'Update contact fields by id.',
                input: UpdateContactSchema,
                handler: (ctx, { id, ...dto }) => this.contacts.update(ctx, id, dto),
            },
            {
                ...base, name: 'crm_contacts_lookup', permission: 'crm.contacts.read',
                description: 'Quick contact picker: up to limit (default 20) active contacts matching search (name or email), optionally of one company_id; returns id, names, email, job title and company.',
                input: LookupQuerySchema.omit({ type: true }),
                handler: (ctx, args) => this.contacts.search(ctx, args),
            },
            {
                ...base, name: 'crm_contacts_duplicates_search', permission: 'crm.contacts.create', any_permissions: ['crm.contacts.update'],
                description: 'Up to five contacts that may be the same person: same email, or same first and last name. exclude_id leaves out the contact being edited.',
                input: ContactDuplicatesQuerySchema,
                handler: (ctx, args) => this.contacts.findDuplicates(ctx, args),
            },
            {
                ...base, name: 'crm_contacts_export', permission: 'crm.contacts.export', sensitive: true, read_only: true,
                description: 'Export the contacts matching the crm_contacts_list filters as CSV text: returns { filename, content, count }.',
                input: ContactQuerySchema,
                handler: (ctx, args) => this.contacts.export(ctx, args),
            },
            {
                ...base, name: 'crm_contacts_assign', permission: 'crm.contacts.assign',
                description: 'Change the owner of a contact.',
                input: z.object({ id: z.string().uuid(), owner_membership_id: z.string().uuid() }),
                handler: (ctx, args) => this.contacts.assign(ctx, args.id, args.owner_membership_id),
            },
            {
                ...base, name: 'crm_contacts_archive', permission: 'crm.contacts.archive',
                description: 'Archive a contact (hidden from lists and pickers; can be restored with crm_contacts_restore).',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.contacts.archive(ctx, args.id, true),
            },
            {
                ...base, name: 'crm_contacts_restore', permission: 'crm.contacts.archive',
                description: 'Restore an archived contact (back in lists and pickers).',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.contacts.archive(ctx, args.id, false),
            },
            {
                ...base, name: 'crm_contacts_delete', permission: 'crm.contacts.delete', sensitive: true,
                description: 'Move a contact to the CRM trash; it can be restored from the trash (crm_trash_restore) until purge_at.',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.contacts.remove(ctx, args.id),
            },
        ]);
    }
}
