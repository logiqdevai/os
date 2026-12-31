import { Body, Controller, Delete, Get, Param, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireOrgMember, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { McpToolPermissionsService } from '@/core/mcp/mcp-tool-permissions.service';
import {
    McpToolNameSchema,
    SetMcpToolPolicyBulkDto,
    SetMcpToolPolicyBulkSchema,
    SetMcpToolPolicyDto,
    SetMcpToolPolicySchema,
    SetMyMcpToolPermissionDto,
    SetMyMcpToolPermissionSchema,
    SetMyMcpToolPermissionsBulkDto,
    SetMyMcpToolPermissionsBulkSchema,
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
    @ApiOperation({
        summary: 'List my MCP tool permissions',
        description: [
            'Lists every MCP tool you may use that changes data, sorted by name, with the mode your AI agents run it in. Tools that only read data always run and are not listed. These settings apply to all your AI agents: MCP clients and the in-app assistant.',
            '',
            "Each item has the tool's `name`, `title`, `description`, `module`, `permission` and `sensitive` flag, plus:",
            '',
            '- `mode`: the effective mode, `ALLOW` (runs without asking), `ASK` (needs your confirmation, the default) or `BLOCK` (never runs).',
            '- `member_mode`: your own choice, or `null` for the default.',
            '- `org_mode` and `max`: the organization policy and the most permissive mode you can choose.',
            '- `locked_by`: `organization_block`, `organization_ask`, `sensitive` or `null`.',
            '',
            '`403` `mcp_tool_member_required` when the caller is not an organization member (for example a service account).',
        ].join('\n'),
    })
    listMine(@CurrentOrg() ctx: OrgContext) {
        return this.permissions.listMine(ctx);
    }

    @Put('mcp-tool-permissions')
    @RequireOrgMember()
    @ApiOperation({
        summary: 'Set my mode for many MCP tools at once',
        description: [
            'Sets one mode (`ALLOW`, `ASK` or `BLOCK`) for every tool in `tools`, for example all tools or all tools of one module. A tool that cannot take the mode (a sensitive tool, or one the organization set to always ask or never) gets the most permissive mode it may have instead, so the request never fails on one locked tool.',
            '',
            'Returns the tools with their new effective modes, `changed` (how many changed) and `limited` (how many got a stricter mode than asked).',
            '',
            '`404` `mcp_tool_not_found` when a name is unknown or not available to you; `400` `mcp_tool_read_only` for a read-only tool.',
        ].join('\n'),
    })
    setMineBulk(@CurrentOrg() ctx: OrgContext, @Body(new ZodValidationPipe(SetMyMcpToolPermissionsBulkSchema)) dto: SetMyMcpToolPermissionsBulkDto) {
        return this.permissions.setMineBulk(ctx, dto.tools, dto.mode);
    }

    @Put('mcp-tool-permissions/:tool')
    @RequireOrgMember()
    @ApiOperation({
        summary: 'Set my mode for an MCP tool',
        description: [
            'Sets how your AI agents run one tool that changes data: `ALLOW` (always allow), `ASK` (confirm every time, the default) or `BLOCK` (never). A tool set to `BLOCK` is hidden from your MCP clients. Returns the tool with its new effective mode.',
            '',
            'Every change records an `mcp_tool_permission.changed` audit event. This setting is only available over REST, so an AI agent can never widen its own permissions.',
            '',
            '**Errors.** `400` `mcp_tool_sensitive` when choosing `ALLOW` for a sensitive tool; `403` `mcp_tool_locked` when choosing `ALLOW` while the organization policy is `ASK` or `BLOCK`; `400` `mcp_tool_read_only` for a tool that only reads data; `404` `mcp_tool_not_found` when the tool does not exist or you cannot use it; `403` `mcp_tool_member_required`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'tool', description: 'Name of the MCP tool, in the form `<module>_<resource>_<action>` (lowercase letters, digits and underscores, up to 120 characters).' })
    setMine(@CurrentOrg() ctx: OrgContext, @Param('tool', new ZodValidationPipe(McpToolNameSchema)) tool: string, @Body(new ZodValidationPipe(SetMyMcpToolPermissionSchema)) dto: SetMyMcpToolPermissionDto) {
        return this.permissions.setMine(ctx, tool, dto.mode);
    }

    @Delete('mcp-tool-permissions/:tool')
    @RequireOrgMember()
    @ApiOperation({
        summary: 'Reset my mode for an MCP tool',
        description: [
            'Removes your own setting for one tool, so your AI agents go back to asking for confirmation before running it (or follow the organization policy when it is stricter). Returns the tool with its effective mode and records an `mcp_tool_permission.changed` audit event.',
            '',
            '`400` `mcp_tool_read_only`, `404` `mcp_tool_not_found` and `403` `mcp_tool_member_required` as for setting a mode.',
        ].join('\n'),
    })
    @ApiParam({ name: 'tool', description: 'Name of the MCP tool, in the form `<module>_<resource>_<action>` (lowercase letters, digits and underscores, up to 120 characters).' })
    resetMine(@CurrentOrg() ctx: OrgContext, @Param('tool', new ZodValidationPipe(McpToolNameSchema)) tool: string) {
        return this.permissions.resetMine(ctx, tool);
    }

    // --- Organization policy (every caller) ----------------------------------------------------------------------------

    @Get('mcp-tool-policy')
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'List the organization MCP tool policy',
        description: [
            "Lists every MCP tool that changes data in the organization's enabled modules, sorted by name, with the organization policy for it.",
            '',
            "Each item has the tool's `name`, `title`, `description`, `module`, `permission` and `sensitive` flag, `org_mode` (`ASK`, `BLOCK`, or `null` when members choose), `updated_at` of the policy, and `members_allowing`: how many members set the tool to always allow (always `0` for sensitive tools, which can never be always allowed).",
        ].join('\n'),
    })
    listPolicy(@CurrentOrg() ctx: OrgContext) {
        return this.permissions.listPolicy(ctx);
    }

    @Put('mcp-tool-policy')
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Set the organization MCP tool policy for many tools at once',
        description: [
            'Sets one policy for every tool in `tools`, for example all tools or all tools of one module: `ASK` (always confirmed, for every caller), `BLOCK` (never, for every caller) or `null` (no policy: members choose). Returns `changed`, how many tools changed. Every change is recorded in the audit log.',
            '',
            '`404` `mcp_tool_not_found` when a name is unknown or its module is not enabled; `400` `mcp_tool_read_only` for a read-only tool.',
        ].join('\n'),
    })
    setPolicyBulk(@CurrentOrg() ctx: OrgContext, @Body(new ZodValidationPipe(SetMcpToolPolicyBulkSchema)) dto: SetMcpToolPolicyBulkDto) {
        return this.permissions.setPolicyBulk(ctx, dto.tools, dto.mode);
    }

    @Put('mcp-tool-policy/:tool')
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Set the organization policy for an MCP tool',
        description: [
            "Sets the organization policy for one tool that changes data, for every caller: members' AI agents, the in-app assistant, service accounts and API keys.",
            '',
            '- `ASK`: every call needs confirmation; members can no longer choose always allow.',
            '- `BLOCK`: the tool never runs over MCP and is hidden from MCP clients.',
            '',
            'Returns the tool with `org_mode` and `updated_at`. Records an `mcp_tool_permission.changed` audit event. Only available over REST, never as an MCP tool.',
            '',
            '**Errors.** `400` `mcp_tool_read_only` for a tool that only reads data; `404` `mcp_tool_not_found` for an unknown tool.',
        ].join('\n'),
    })
    @ApiParam({ name: 'tool', description: 'Name of the MCP tool, in the form `<module>_<resource>_<action>` (lowercase letters, digits and underscores, up to 120 characters).' })
    setPolicy(@CurrentOrg() ctx: OrgContext, @Param('tool', new ZodValidationPipe(McpToolNameSchema)) tool: string, @Body(new ZodValidationPipe(SetMcpToolPolicySchema)) dto: SetMcpToolPolicyDto) {
        return this.permissions.setPolicy(ctx, tool, dto.mode);
    }

    @Delete('mcp-tool-policy/:tool')
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Remove the organization policy for an MCP tool',
        description: [
            'Removes the organization policy for one tool, so each member chooses again how their AI agents run it; service accounts and API keys then run it without asking unless the tool is sensitive. Returns the tool with `org_mode: null`.',
            '',
            'Records an `mcp_tool_permission.changed` audit event when a policy existed; removing a policy that does not exist changes nothing. `400` `mcp_tool_read_only`; `404` `mcp_tool_not_found`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'tool', description: 'Name of the MCP tool, in the form `<module>_<resource>_<action>` (lowercase letters, digits and underscores, up to 120 characters).' })
    resetPolicy(@CurrentOrg() ctx: OrgContext, @Param('tool', new ZodValidationPipe(McpToolNameSchema)) tool: string) {
        return this.permissions.resetPolicy(ctx, tool);
    }
}
