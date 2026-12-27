import { SCIM, SCIM_MAX_RESULTS } from './scim.utils';

/** RFC 7643 §5–7 discovery documents for /scim/v2/ServiceProviderConfig, /ResourceTypes and /Schemas. */

export const serviceProviderConfig = (base: string, documentationUri: string) => ({
    schemas: [SCIM.SP_CONFIG],
    documentationUri,
    patch: { supported: true },
    bulk: { supported: false, maxOperations: 0, maxPayloadSize: 0 },
    filter: { supported: true, maxResults: SCIM_MAX_RESULTS },
    changePassword: { supported: false },
    sort: { supported: false },
    etag: { supported: false },
    authenticationSchemes: [
        {
            type: 'oauthbearertoken',
            name: 'Bearer token',
            description: 'A SCIM token created in Admin → Single sign-on, sent as "Authorization: Bearer <token>".',
            primary: true,
        },
    ],
    meta: { resourceType: 'ServiceProviderConfig', location: `${base}/ServiceProviderConfig` },
});

export const resourceTypes = (base: string) => [
    {
        schemas: [SCIM.RESOURCE_TYPE],
        id: 'User',
        name: 'User',
        endpoint: '/Users',
        description: 'A member of the organization (Membership) with their account',
        schema: SCIM.USER,
        schemaExtensions: [],
        meta: { resourceType: 'ResourceType', location: `${base}/ResourceTypes/User` },
    },
    {
        schemas: [SCIM.RESOURCE_TYPE],
        id: 'Group',
        name: 'Group',
        endpoint: '/Groups',
        description: 'An identity-provider group; its name is matched against the SSO group mappings',
        schema: SCIM.GROUP,
        schemaExtensions: [],
        meta: { resourceType: 'ResourceType', location: `${base}/ResourceTypes/Group` },
    },
];

const attr = (name: string, type: string, extra: Record<string, unknown> = {}) => ({
    name,
    type,
    multiValued: false,
    required: false,
    caseExact: false,
    mutability: 'readWrite',
    returned: 'default',
    uniqueness: 'none',
    ...extra,
});

export const schemas = (base: string) => [
    {
        schemas: [SCIM.SCHEMA],
        id: SCIM.USER,
        name: 'User',
        description: 'Organization member',
        attributes: [
            attr('userName', 'string', { required: true, uniqueness: 'server', description: 'Work email address on a verified domain' }),
            attr('name', 'complex', { subAttributes: [attr('givenName', 'string'), attr('familyName', 'string'), attr('formatted', 'string', { mutability: 'readOnly' })] }),
            attr('displayName', 'string'),
            attr('title', 'string'),
            attr('active', 'boolean', { description: 'false deactivates the membership' }),
            attr('externalId', 'string', { caseExact: true }),
            attr('emails', 'complex', { multiValued: true, mutability: 'readOnly', subAttributes: [attr('value', 'string'), attr('type', 'string'), attr('primary', 'boolean')] }),
            attr('groups', 'complex', { multiValued: true, mutability: 'readOnly', subAttributes: [attr('value', 'string'), attr('display', 'string'), attr('$ref', 'reference')] }),
        ],
        meta: { resourceType: 'Schema', location: `${base}/Schemas/${SCIM.USER}` },
    },
    {
        schemas: [SCIM.SCHEMA],
        id: SCIM.GROUP,
        name: 'Group',
        description: 'Identity-provider group',
        attributes: [
            attr('displayName', 'string', { required: true, uniqueness: 'server' }),
            attr('externalId', 'string', { caseExact: true }),
            attr('members', 'complex', { multiValued: true, subAttributes: [attr('value', 'string', { mutability: 'immutable' }), attr('display', 'string', { mutability: 'readOnly' }), attr('$ref', 'reference', { mutability: 'immutable' })] }),
        ],
        meta: { resourceType: 'Schema', location: `${base}/Schemas/${SCIM.GROUP}` },
    },
];
