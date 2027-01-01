import { SsoConfiguration } from 'generated/prisma';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { Request } from 'express';

/** The authenticated SCIM caller: one token of one identity provider of one organization. */
export interface ScimCaller {
    token_id: string;
    token_name: string;
    organization_id: string;
    sso_configuration: SsoConfiguration;
    /** Audit-only context (actor SYSTEM, channel api). Holds no permissions; SCIM never calls permission-checked services. */
    ctx: OrgContext;
}

export type ScimRequest = Request & { scim?: ScimCaller; scimResource?: { type: string; id: string | null } };
