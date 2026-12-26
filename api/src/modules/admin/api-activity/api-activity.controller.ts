import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { ApiActivityService } from './api-activity.service';
import { ApiCallQuery, ApiCallQuerySchema } from './dto/api-call-query.schema';

@ApiTags('Admin · Agent & API activity')
@ApiBearerAuth()
@Controller('api-activity')
@UseGuards(JwtGuard, PermissionsGuard)
export class ApiActivityController {
    constructor(private readonly activity: ApiActivityService) { }

    @Get()
    @RequirePermission('organizations.api_activity.read')
    @ApiOperation({ summary: 'Calls made outside the web app (MCP tool calls + REST API requests), with the count waiting for confirmation' })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ApiCallQuerySchema)) query: ApiCallQuery) {
        return this.activity.findAll(ctx, query);
    }

    @Post(':id/confirm')
    @HttpCode(200)
    @RequirePermission('organizations.api_activity.read')
    @ApiOperation({ summary: 'Confirm a parked sensitive MCP call; it runs as the original caller. The confirmer also needs the tool permission.' })
    confirm(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.activity.confirm(ctx, id);
    }

    @Post(':id/reject')
    @HttpCode(200)
    @RequirePermission('organizations.api_activity.read')
    @ApiOperation({ summary: 'Reject a parked MCP call. The confirmer also needs the tool permission.' })
    reject(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.activity.reject(ctx, id);
    }
}
