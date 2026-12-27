import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, Req, UseFilters, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiExcludeController } from '@nestjs/swagger';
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

    @Get('ServiceProviderConfig')
    serviceProviderConfig() {
        const app = (this.config.get<string>('APP_URL') ?? 'http://localhost:5173').replace(/\/+$/, '');
        return serviceProviderConfig(this.scim.base(), `${app}/guide/admin/provision-members-with-scim`);
    }

    @Get('ResourceTypes')
    resourceTypes() {
        const list = resourceTypes(this.scim.base());
        return listResponse(list, list.length, 1);
    }

    @Get('ResourceTypes/:id')
    resourceType(@Param('id') id: string) {
        const found = resourceTypes(this.scim.base()).find((r) => r.id === id);
        if (!found) throw new ScimError(404, `Resource type ${id.slice(0, 60)} not found`);
        return found;
    }

    @Get('Schemas')
    schemas() {
        const list = schemas(this.scim.base());
        return listResponse(list, list.length, 1);
    }

    @Get('Schemas/:id')
    schema(@Param('id') id: string) {
        const found = schemas(this.scim.base()).find((s) => s.id === id);
        if (!found) throw new ScimError(404, `Schema ${id.slice(0, 120)} not found`);
        return found;
    }

    // ---------------------------------------------------------------------------------------------
    // Users
    // ---------------------------------------------------------------------------------------------

    @Get('Users')
    listUsers(@Req() req: ScimRequest, @Query() query: Q) {
        return this.scim.listUsers(caller(req), query);
    }

    @Get('Users/:id')
    getUser(@Req() req: ScimRequest, @Param('id') id: string) {
        return this.scim.getUser(caller(req), id);
    }

    @Post('Users')
    @HttpCode(201)
    async createUser(@Req() req: ScimRequest, @Body() body: B) {
        const user = await this.scim.createUser(caller(req), body);
        req.scimResource = { type: 'scim_user', id: user.id };
        return user;
    }

    @Put('Users/:id')
    replaceUser(@Req() req: ScimRequest, @Param('id') id: string, @Body() body: B) {
        return this.scim.replaceUser(caller(req), id, body);
    }

    @Patch('Users/:id')
    patchUser(@Req() req: ScimRequest, @Param('id') id: string, @Body() body: B) {
        return this.scim.patchUser(caller(req), id, body);
    }

    @Delete('Users/:id')
    @HttpCode(204)
    async deleteUser(@Req() req: ScimRequest, @Param('id') id: string) {
        await this.scim.deleteUser(caller(req), id);
    }

    // ---------------------------------------------------------------------------------------------
    // Groups
    // ---------------------------------------------------------------------------------------------

    @Get('Groups')
    listGroups(@Req() req: ScimRequest, @Query() query: Q) {
        return this.scim.listGroups(caller(req), query);
    }

    @Get('Groups/:id')
    getGroup(@Req() req: ScimRequest, @Param('id') id: string, @Query() query: Q) {
        return this.scim.getGroup(caller(req), id, query);
    }

    @Post('Groups')
    @HttpCode(201)
    async createGroup(@Req() req: ScimRequest, @Body() body: B) {
        const group = await this.scim.createGroup(caller(req), body);
        req.scimResource = { type: 'scim_group', id: group.id };
        return group;
    }

    @Put('Groups/:id')
    replaceGroup(@Req() req: ScimRequest, @Param('id') id: string, @Body() body: B) {
        return this.scim.replaceGroup(caller(req), id, body);
    }

    @Patch('Groups/:id')
    patchGroup(@Req() req: ScimRequest, @Param('id') id: string, @Body() body: B, @Query() query: Q) {
        return this.scim.patchGroup(caller(req), id, body, query);
    }

    @Delete('Groups/:id')
    @HttpCode(204)
    async deleteGroup(@Req() req: ScimRequest, @Param('id') id: string) {
        await this.scim.deleteGroup(caller(req), id);
    }

    /** Bulk is not supported (ServiceProviderConfig says so). */
    @Post('Bulk')
    bulk() {
        throw new ScimError(501, 'Bulk operations are not supported', undefined);
    }
}

