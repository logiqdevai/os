import { Body, Controller, Delete, Get, Param, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireOrgMember, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { McpToolPermissionsService } from '@/core/mcp/mcp-tool-permissions.service';
import {
    McpToolNameSchema,
    SetMcpToolPolicyDto,
    SetMcpToolPolicySchema,
    SetMyMcpToolPermissionDto,
    SetMyMcpToolPermissionSchema,
} from './dto/mcp-tool-permission.schema';

const MANAGE = 'organizations.mcp_tools.manage';

/**
 * MCP tool permissions (01 §75): Always allow · Ask · Never for the MCP tools that change data, enforced by McpService for
 * every caller (OAuth MCP clients such as Claude or ChatGPT, the in-app assistant, service accounts and API keys).
 * Member level = the member's own choice for all their AI agents (self-service); organization level = the policy for
 * everyone (organizations.mcp_tools.manage). REST only — deliberately NOT registered as MCP tools, so an AI agent can
 * never widen its own permissions. Every change writes `mcp_tool_permission.changed`.
 */
@ApiTags('Admin · MCP')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtGuard, PermissionsGuard)
export class McpToolPermissionsController {
    constructor(private readonly permissions: McpToolPermissionsService) { }

    // --- Member level (all my AI agents) -------------------------------------------------------------------------------

    @Get('mcp-tool-permissions')
    @RequireOrgMember()
    @ApiOperation({ summary: 'My MCP tool permissions: every tool I can use that changes data, with my mode and the organization lock' })
    listMine(@CurrentOrg() ctx: OrgContext) {
        return this.permissions.listMine(ctx);
    }

    @Put('mcp-tool-permissions/:tool')
    @RequireOrgMember()
    @ApiOperation({ summary: 'Set my mode for one tool, for all my AI agents (ALLOW · ASK · BLOCK). ALLOW is refused for sensitive tools and when the organization requires confirmation' })
    setMine(@CurrentOrg() ctx: OrgContext, @Param('tool', new ZodValidationPipe(McpToolNameSchema)) tool: string, @Body(new ZodValidationPipe(SetMyMcpToolPermissionSchema)) dto: SetMyMcpToolPermissionDto) {
        return this.permissions.setMine(ctx, tool, dto.mode);
    }

    @Delete('mcp-tool-permissions/:tool')
    @RequireOrgMember()
    @ApiOperation({ summary: 'Reset my mode for one tool to the default (Ask)' })
    resetMine(@CurrentOrg() ctx: OrgContext, @Param('tool', new ZodValidationPipe(McpToolNameSchema)) tool: string) {
        return this.permissions.resetMine(ctx, tool);
    }

    // --- Organization policy (every caller) ----------------------------------------------------------------------------

    @Get('mcp-tool-policy')
    @RequirePermission(MANAGE)
    @ApiOperation({ summary: 'Organization MCP tool policy: every tool that changes data, with its policy and how many members always allow it' })
    listPolicy(@CurrentOrg() ctx: OrgContext) {
        return this.permissions.listPolicy(ctx);
    }

    @Put('mcp-tool-policy/:tool')
    @RequirePermission(MANAGE)
    @ApiOperation({ summary: 'Set the organization policy for one tool: ASK (always confirmed, for every caller) or BLOCK (never, for every caller)' })
    setPolicy(@CurrentOrg() ctx: OrgContext, @Param('tool', new ZodValidationPipe(McpToolNameSchema)) tool: string, @Body(new ZodValidationPipe(SetMcpToolPolicySchema)) dto: SetMcpToolPolicyDto) {
        return this.permissions.setPolicy(ctx, tool, dto.mode);
    }

    @Delete('mcp-tool-policy/:tool')
    @RequirePermission(MANAGE)
    @ApiOperation({ summary: 'Remove the organization policy for one tool (members choose)' })
    resetPolicy(@CurrentOrg() ctx: OrgContext, @Param('tool', new ZodValidationPipe(McpToolNameSchema)) tool: string) {
        return this.permissions.resetPolicy(ctx, tool);
    }
}
