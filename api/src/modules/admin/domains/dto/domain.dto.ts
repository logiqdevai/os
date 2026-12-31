import { z } from 'zod';
import { DomainVerificationStatus } from 'generated/prisma';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

const DOMAIN = /^(?=.{3,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/** Accepts "https://www.Agency.com/path" style input and keeps only the host name. */
const domainField = z
    .string()
    .trim()
    .toLowerCase()
    .transform((v) => v.replace(/^[a-z]+:\/\//, '').replace(/\/.*$/, '').replace(/^@/, '').replace(/\.$/, ''))
    .refine((v) => DOMAIN.test(v), 'Enter a domain like agency.com (no protocol or path)');

export const CreateDomainSchema = z.object({
    domain: domainField.meta({ description: 'The email domain to add. A protocol, path, leading `@` or trailing dot is stripped and the value is lowercased.', example: 'agency.com' }),
    allow_discovery: z.boolean().optional().describe('Whether people with an email address on this domain may discover the organization. Defaults to `false`.'),
    auto_provision: z.boolean().optional().describe('Whether people signing in with SSO on this domain get a membership automatically (just-in-time), when the SSO connection also has auto-provisioning on. A new domain is not verified yet, so only `false` is accepted here (`400` `domain_not_verified`); turn it on with an update after verification.'),
});
export type CreateDomainInput = z.infer<typeof CreateDomainSchema>;

export const UpdateDomainSchema = z.object({
    allow_discovery: z.boolean().optional().describe('Whether people with an email address on this domain may discover the organization.'),
    auto_provision: z.boolean().optional().describe('Whether people signing in with SSO on this domain get a membership automatically, when the SSO connection also has auto-provisioning on. Requires a verified domain to turn on.'),
}).strict();
export type UpdateDomainInput = z.infer<typeof UpdateDomainSchema>;

export const DomainQuerySchema = BaseListQuerySchema.extend({
    status: z.nativeEnum(DomainVerificationStatus).optional().describe('Only domains with this verification status: `PENDING`, `VERIFIED`, `FAILED` or `REVOKED`.'),
});
export type DomainQuery = z.infer<typeof DomainQuerySchema>;
