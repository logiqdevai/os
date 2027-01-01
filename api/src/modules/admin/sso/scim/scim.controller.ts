import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, Req, UseFilters, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiBody, ApiExcludeController, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ScimAuthGuard } from './scim-auth.guard';
import { ScimExceptionFilter } from './scim-exception.filter';
import { resourceTypes, schemas, serviceProviderConfig } from './scim-discovery';
import { ScimService } from './scim.service';
import { listResponse, ScimError } from './scim.utils';
import { ScimCaller, ScimRequest } from './interfaces/scim-auth.interface';
import { appBaseUrl } from '@/shared/config/app-urls';

type Q = Record<string, unknown>;
type B = Record<string, unknown>;

const caller = (req: ScimRequest): ScimCaller => req.scim!;

const USER_ID = { name: 'id', description: 'SCIM id of the user: the ID of the organization membership (UUID).' };
const GROUP_ID = { name: 'id', description: 'SCIM id of the group (UUID).' };
const FILTER_USERS = { name: 'filter', required: false, description: 'SCIM filter: one or more `attr eq value` clauses joined with `and`. Supported attributes: `userName`, `emails` / `emails.value`, `externalId`, `id`, `displayName`, `active`. Example: `userName eq "ana@agency.com"`.', schema: { type: 'string' } };
const FILTER_GROUPS = { name: 'filter', required: false, description: 'SCIM filter: one or more `attr eq value` clauses joined with `and`. Supported attributes: `displayName`, `externalId`, `id`, `members.value`. Example: `displayName eq "Engineering"`.', schema: { type: 'string' } };
const START_INDEX = { name: 'startIndex', required: false, description: '1-based index of the first result. Defaults to 1.', schema: { type: 'integer' } };
const COUNT = { name: 'count', required: false, description: 'Maximum number of results, 0–200. Defaults to 100.', schema: { type: 'integer' } };
const EXCLUDED = { name: 'excludedAttributes', required: false, description: 'Send `members` to leave the member list out of the response.', schema: { type: 'string' } };
const USER_BODY = { description: 'SCIM 2.0 User resource (`urn:ietf:params:scim:schemas:core:2.0:User`). Recognised attributes: `userName` (work email; on create the primary `emails` value is used when it is missing), `name.givenName`, `name.familyName`, `displayName`, `title`, `externalId`, `active`.', schema: { type: 'object', additionalProperties: true } };
const GROUP_BODY = { description: 'SCIM 2.0 Group resource: `displayName` (required on create), optional `externalId` and `members` (`[{ "value": "<user id>" }]`).', schema: { type: 'object', additionalProperties: true } };
const PATCH_BODY = { description: 'SCIM PatchOp: `schemas: ["urn:ietf:params:scim:api:messages:2.0:PatchOp"]` and up to 1000 `Operations` with `op` `add`, `replace` or `remove` (case-insensitive), an optional `path` and a `value`.', schema: { type: 'object', additionalProperties: true } };

/**
 * SCIM 2.0 service provider (RFC 7643 / 7644) for identity providers: Users = organization members,
 * Groups = provider groups matched against the SSO group mappings. Authenticated with a ScimToken (Bearer); everything is
 * scoped to the token's organization, identity provider and verified domains. Tokens are managed on /admin/sso
 * (organizations.sso.manage). Responses and errors are application/scim+json.
 */
@ApiTags('Admin · SCIM')
@ApiExcludeController()
@ApiBearerAuth()
@Controller('scim/v2')
@UseGuards(ScimAuthGuard)
@UseFilters(ScimExceptionFilter)
export class ScimController {
    constructor(
        private readonly scim: ScimService,
        private readonly config: ConfigService,
    ) { }

    @ApiOperation({
        summary: 'Get the service provider configuration',
        description: 'Returns the SCIM `ServiceProviderConfig`: PATCH and filtering are supported (up to 200 results per page); bulk operations, sorting, ETags and password changes are not. Authentication is a bearer token (`oauthbearertoken`), and `documentationUri` links to the provisioning guide.',
    })
    @Get('ServiceProviderConfig')
    serviceProviderConfig() {
        const app = appBaseUrl(this.config);
        return serviceProviderConfig(this.scim.base(), `${app}/guide/admin/provision-members-with-scim`);
    }

    @ApiOperation({
        summary: 'List resource types',
        description: 'Returns the supported resource types, `User` (organization members) and `Group` (identity provider groups), as a SCIM `ListResponse`.',
    })
    @Get('ResourceTypes')
    resourceTypes() {
        const list = resourceTypes(this.scim.base());
        return listResponse(list, list.length, 1);
    }

    @ApiOperation({
        summary: 'Get a resource type',
        description: 'Returns one resource type by id (`User` or `Group`). Unknown ids answer `404`.',
    })
    @ApiParam({ name: 'id', description: 'Resource type id: `User` or `Group`.' })
    @Get('ResourceTypes/:id')
    resourceType(@Param('id') id: string) {
        const found = resourceTypes(this.scim.base()).find((r) => r.id === id);
        if (!found) throw new ScimError(404, `Resource type ${id.slice(0, 60)} not found`);
        return found;
    }

    @ApiOperation({
        summary: 'List schemas',
        description: 'Returns the SCIM schema definitions this service provider supports, as a `ListResponse`.',
    })
    @Get('Schemas')
    schemas() {
        const list = schemas(this.scim.base());
        return listResponse(list, list.length, 1);
    }

    @ApiOperation({
        summary: 'Get a schema',
        description: 'Returns one schema definition by its URN, for example `urn:ietf:params:scim:schemas:core:2.0:User`. Unknown URNs answer `404`.',
    })
    @ApiParam({ name: 'id', description: 'Schema URN, e.g. `urn:ietf:params:scim:schemas:core:2.0:User`.' })
    @Get('Schemas/:id')
    schema(@Param('id') id: string) {
        const found = schemas(this.scim.base()).find((s) => s.id === id);
        if (!found) throw new ScimError(404, `Schema ${id.slice(0, 120)} not found`);
        return found;
    }

    // ---------------------------------------------------------------------------------------------
    // Users
    // ---------------------------------------------------------------------------------------------

    @ApiOperation({
        summary: 'List users',
        description: ['Lists the organization\'s internal members whose email is on one of its verified domains, as SCIM Users in a `ListResponse`. The user `id` is the membership ID and `userName` is the sign-in email.', '', 'Only `eq` filters joined with `and` are supported; anything else answers `400` with `scimType` `invalidFilter`. Paginate with `startIndex` and `count`.'].join('\n'),
    })
    @ApiQuery(FILTER_USERS)
    @ApiQuery(START_INDEX)
    @ApiQuery(COUNT)
    @Get('Users')
    listUsers(@Req() req: ScimRequest, @Query() query: Q) {
        return this.scim.listUsers(caller(req), query);
    }

    @ApiOperation({
        summary: 'Get a user',
        description: 'Returns one member as a SCIM User, including `active` (false when the membership is suspended or deactivated). Members outside the token\'s scope (guests, or emails off the verified domains) answer `404`.',
    })
    @ApiParam(USER_ID)
    @Get('Users/:id')
    getUser(@Req() req: ScimRequest, @Param('id') id: string) {
        return this.scim.getUser(caller(req), id);
    }

    @ApiOperation({
        summary: 'Provision a user',
        description: ['Creates a member from a SCIM User. `userName` (or the primary email) must be a work email on one of the organization\'s verified domains; otherwise the API answers `400` `invalidValue`.', '', '- A new account is created when none exists, already verified, so the person signs in with SSO.', '- A pending member invitation for the same email is accepted, applying its role, branch and team.', '- A previously deactivated member is reactivated instead of duplicated.', '', 'An existing active member answers `409` `uniqueness`, as does a guest or external collaborator. Access then follows the group mappings of the groups the user is pushed into. The change is audited.'].join('\n'),
    })
    @ApiBody(USER_BODY)
    @Post('Users')
    @HttpCode(201)
    async createUser(@Req() req: ScimRequest, @Body() body: B) {
        const user = await this.scim.createUser(caller(req), body);
        req.scimResource = { type: 'scim_user', id: user.id };
        return user;
    }

    @ApiOperation({
        summary: 'Replace a user',
        description: 'Replaces the member\'s attributes with the ones sent: optional attributes you leave out (`externalId`, `title`) are cleared. `userName` is the sign-in email and cannot change (`400` `mutability`). Sending `active: false` deactivates the member and ends their sessions. The change is audited.',
    })
    @ApiParam(USER_ID)
    @ApiBody(USER_BODY)
    @Put('Users/:id')
    replaceUser(@Req() req: ScimRequest, @Param('id') id: string, @Body() body: B) {
        return this.scim.replaceUser(caller(req), id, body);
    }

    @ApiOperation({
        summary: 'Update a user',
        description: ['Applies a SCIM PatchOp to a member. Supported paths: `active`, `userName` (must stay the same), `externalId`, `title`, `displayName`, `name`, `name.givenName`, `name.familyName`; operations without a path take an object of these attributes.', '', '`active: false` deactivates the membership and ends its sessions in this organization; `active: true` reactivates it. The organization\'s only owner can never be deactivated (`400` `mutability`). The change is audited.'].join('\n'),
    })
    @ApiParam(USER_ID)
    @ApiBody(PATCH_BODY)
    @Patch('Users/:id')
    patchUser(@Req() req: ScimRequest, @Param('id') id: string, @Body() body: B) {
        return this.scim.patchUser(caller(req), id, body);
    }

    @ApiOperation({
        summary: 'Deprovision a user',
        description: 'Deactivates the membership: the member\'s sessions in this organization end, they leave every SCIM group of this identity provider (access granted through group mappings is re-synced) and their `externalId` is cleared. Everything they created stays; an administrator can remove the member for good from the members API. Answers `204`.',
    })
    @ApiParam(USER_ID)
    @Delete('Users/:id')
    @HttpCode(204)
    async deleteUser(@Req() req: ScimRequest, @Param('id') id: string) {
        await this.scim.deleteUser(caller(req), id);
    }

    // ---------------------------------------------------------------------------------------------
    // Groups
    // ---------------------------------------------------------------------------------------------

    @ApiOperation({
        summary: 'List groups',
        description: ['Lists the groups this identity provider has pushed, as SCIM Groups in a `ListResponse`. Groups are matched by `displayName` against the provider\'s group mappings to grant roles, teams, branches and modules.', '', 'Only `eq` filters joined with `and` are supported. Send `excludedAttributes=members` to leave member lists out.'].join('\n'),
    })
    @ApiQuery(FILTER_GROUPS)
    @ApiQuery(START_INDEX)
    @ApiQuery(COUNT)
    @ApiQuery(EXCLUDED)
    @Get('Groups')
    listGroups(@Req() req: ScimRequest, @Query() query: Q) {
        return this.scim.listGroups(caller(req), query);
    }

    @ApiOperation({
        summary: 'Get a group',
        description: 'Returns one pushed group with its members (`value` is the user id, `display` the email). Send `excludedAttributes=members` to leave the member list out.',
    })
    @ApiParam(GROUP_ID)
    @ApiQuery(EXCLUDED)
    @Get('Groups/:id')
    getGroup(@Req() req: ScimRequest, @Param('id') id: string, @Query() query: Q) {
        return this.scim.getGroup(caller(req), id, query);
    }

    @ApiOperation({
        summary: 'Create a group',
        description: 'Creates a group for this identity provider. `displayName` is required and must be unique per provider (`409` `uniqueness`). Members outside the token\'s scope are ignored. Members of the new group get the access of the matching group mapping right away. The change is audited.',
    })
    @ApiBody(GROUP_BODY)
    @Post('Groups')
    @HttpCode(201)
    async createGroup(@Req() req: ScimRequest, @Body() body: B) {
        const group = await this.scim.createGroup(caller(req), body);
        req.scimResource = { type: 'scim_group', id: group.id };
        return group;
    }

    @ApiOperation({
        summary: 'Replace a group',
        description: 'Replaces the group\'s `displayName`, `externalId` and full member list. Members added or removed, and every member when the group is renamed, have their access re-synced from the group mappings. The change is audited.',
    })
    @ApiParam(GROUP_ID)
    @ApiBody(GROUP_BODY)
    @Put('Groups/:id')
    replaceGroup(@Req() req: ScimRequest, @Param('id') id: string, @Body() body: B) {
        return this.scim.replaceGroup(caller(req), id, body);
    }

    @ApiOperation({
        summary: 'Update a group',
        description: ['Applies a SCIM PatchOp to a group. Supported paths: `displayName` (cannot be removed), `externalId`, `members` (`add`, `replace`, or `remove` with a value list; `remove` without a value clears all members) and `members[value eq "<id>"]` (remove only). Operations without a path take an object with `displayName`, `externalId` and/or `members`.', '', 'Affected members have their access re-synced from the group mappings. Unsupported paths answer `400` `invalidPath`.'].join('\n'),
    })
    @ApiParam(GROUP_ID)
    @ApiQuery(EXCLUDED)
    @ApiBody(PATCH_BODY)
    @Patch('Groups/:id')
    patchGroup(@Req() req: ScimRequest, @Param('id') id: string, @Body() body: B, @Query() query: Q) {
        return this.scim.patchGroup(caller(req), id, body, query);
    }

    @ApiOperation({
        summary: 'Delete a group',
        description: "Deletes a pushed group. Former members lose the access that came from the group's mapping (their access is re-synced from their remaining groups); their memberships stay. Answers `204`.",
    })
    @ApiParam(GROUP_ID)
    @Delete('Groups/:id')
    @HttpCode(204)
    async deleteGroup(@Req() req: ScimRequest, @Param('id') id: string) {
        await this.scim.deleteGroup(caller(req), id);
    }

    /** Bulk is not supported (ServiceProviderConfig says so). */
    @ApiOperation({
        summary: 'Run bulk operations',
        description: 'Bulk operations are not supported: this endpoint always answers `501`, as advertised in the service provider configuration.',
    })
    @Post('Bulk')
    bulk() {
        throw new ScimError(501, 'Bulk operations are not supported', undefined);
    }
}

