import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, Req, UseFilters, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiExcludeController, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ScimAuthGuard, ScimCaller, ScimRequest } from './scim-auth.guard';
import { ScimExceptionFilter } from './scim-exception.filter';
import { resourceTypes, schemas, serviceProviderConfig } from './scim-discovery';
import { ScimService } from './scim.service';
import { listResponse, ScimError } from './scim.utils';

type Q = Record<string, unknown>;
type B = Record<string, unknown>;

const caller = (req: ScimRequest): ScimCaller => req.scim!;

/**
 * SCIM 2.0 service provider (RFC 7643 / 7644) for identity providers (01 §68): Users = organization members,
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

    @ApiOperation({ summary: 'SCIM: get the service provider configuration' })
    @Get('ServiceProviderConfig')
    serviceProviderConfig() {
        const app = (this.config.get<string>('APP_URL') ?? 'http://localhost:5173').replace(/\/+$/, '');
        return serviceProviderConfig(this.scim.base(), `${app}/guide/admin/provision-members-with-scim`);
    }

    @ApiOperation({ summary: 'SCIM: list resource types' })
    @Get('ResourceTypes')
    resourceTypes() {
        const list = resourceTypes(this.scim.base());
        return listResponse(list, list.length, 1);
    }

    @ApiOperation({ summary: 'SCIM: get a resource type' })
    @Get('ResourceTypes/:id')
    resourceType(@Param('id') id: string) {
        const found = resourceTypes(this.scim.base()).find((r) => r.id === id);
        if (!found) throw new ScimError(404, `Resource type ${id.slice(0, 60)} not found`);
        return found;
    }

    @ApiOperation({ summary: 'SCIM: list schemas' })
    @Get('Schemas')
    schemas() {
        const list = schemas(this.scim.base());
        return listResponse(list, list.length, 1);
    }

    @ApiOperation({ summary: 'SCIM: get a schema' })
    @Get('Schemas/:id')
    schema(@Param('id') id: string) {
        const found = schemas(this.scim.base()).find((s) => s.id === id);
        if (!found) throw new ScimError(404, `Schema ${id.slice(0, 120)} not found`);
        return found;
    }

    // ---------------------------------------------------------------------------------------------
    // Users
    // ---------------------------------------------------------------------------------------------

    @ApiOperation({ summary: 'SCIM: list users (filter=userName eq "…", startIndex, count)' })
    @Get('Users')
    listUsers(@Req() req: ScimRequest, @Query() query: Q) {
        return this.scim.listUsers(caller(req), query);
    }

    @ApiOperation({ summary: 'SCIM: get a user' })
    @Get('Users/:id')
    getUser(@Req() req: ScimRequest, @Param('id') id: string) {
        return this.scim.getUser(caller(req), id);
    }

    @ApiOperation({ summary: 'SCIM: provision a user (email must be on a verified domain)' })
    @Post('Users')
    @HttpCode(201)
    async createUser(@Req() req: ScimRequest, @Body() body: B) {
        const user = await this.scim.createUser(caller(req), body);
        req.scimResource = { type: 'scim_user', id: user.id };
        return user;
    }

    @ApiOperation({ summary: 'SCIM: replace a user' })
    @Put('Users/:id')
    replaceUser(@Req() req: ScimRequest, @Param('id') id: string, @Body() body: B) {
        return this.scim.replaceUser(caller(req), id, body);
    }

    @ApiOperation({ summary: 'SCIM: patch a user (active=false deactivates the member)' })
    @Patch('Users/:id')
    patchUser(@Req() req: ScimRequest, @Param('id') id: string, @Body() body: B) {
        return this.scim.patchUser(caller(req), id, body);
    }

    @ApiOperation({ summary: 'SCIM: deprovision a user (deactivates the membership, keeps their records)' })
    @Delete('Users/:id')
    @HttpCode(204)
    async deleteUser(@Req() req: ScimRequest, @Param('id') id: string) {
        await this.scim.deleteUser(caller(req), id);
    }

    // ---------------------------------------------------------------------------------------------
    // Groups
    // ---------------------------------------------------------------------------------------------

    @ApiOperation({ summary: 'SCIM: list groups (filter, startIndex, count, excludedAttributes=members)' })
    @Get('Groups')
    listGroups(@Req() req: ScimRequest, @Query() query: Q) {
        return this.scim.listGroups(caller(req), query);
    }

    @ApiOperation({ summary: 'SCIM: get a group' })
    @Get('Groups/:id')
    getGroup(@Req() req: ScimRequest, @Param('id') id: string, @Query() query: Q) {
        return this.scim.getGroup(caller(req), id, query);
    }

    @ApiOperation({ summary: 'SCIM: create a group (re-syncs member access from group mappings)' })
    @Post('Groups')
    @HttpCode(201)
    async createGroup(@Req() req: ScimRequest, @Body() body: B) {
        const group = await this.scim.createGroup(caller(req), body);
        req.scimResource = { type: 'scim_group', id: group.id };
        return group;
    }

    @ApiOperation({ summary: 'SCIM: replace a group and its members' })
    @Put('Groups/:id')
    replaceGroup(@Req() req: ScimRequest, @Param('id') id: string, @Body() body: B) {
        return this.scim.replaceGroup(caller(req), id, body);
    }

    @ApiOperation({ summary: 'SCIM: patch a group or its members' })
    @Patch('Groups/:id')
    patchGroup(@Req() req: ScimRequest, @Param('id') id: string, @Body() body: B, @Query() query: Q) {
        return this.scim.patchGroup(caller(req), id, body, query);
    }

    @ApiOperation({ summary: "SCIM: delete a group (re-syncs former members' access)" })
    @Delete('Groups/:id')
    @HttpCode(204)
    async deleteGroup(@Req() req: ScimRequest, @Param('id') id: string) {
        await this.scim.deleteGroup(caller(req), id);
    }

    /** Bulk is not supported (ServiceProviderConfig says so). */
    @ApiOperation({ summary: 'SCIM: bulk operations (not supported, returns 501)' })
    @Post('Bulk')
    bulk() {
        throw new ScimError(501, 'Bulk operations are not supported', undefined);
    }
}

