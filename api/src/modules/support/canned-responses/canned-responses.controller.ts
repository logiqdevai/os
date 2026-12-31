import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { CannedResponsesService } from './canned-responses.service';
import { CannedQuery, CannedQuerySchema, CreateCannedResponseDto, RenderCannedResponseDto, UpdateCannedResponseDto } from './dto/canned-response.dto';

@ApiTags('Support · Canned responses')
@ApiBearerAuth()
@Controller('support/canned-responses')
@UseGuards(JwtGuard, PermissionsGuard)
export class CannedResponsesController {
    constructor(private readonly canned: CannedResponsesService) { }

    @Get()
    @RequireAnyPermission('support.conversations.reply', 'support.canned_responses.manage')
    @ApiOperation({
        summary: 'List canned responses',
        description: [
            'Returns the saved replies you can use: organization-wide ones, team ones for the teams you belong to (all team ones with `support.canned_responses.manage`) and your personal ones. Most used first, then by name.',
            '',
            'Filter by `scope` or `category`; `search` matches the name, shortcut and body. The response also lists every `categories` value in use, for filters.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(CannedQuerySchema)) q: CannedQuery) {
        return this.canned.findAll(ctx, q);
    }

    @Get(':id')
    @RequireAnyPermission('support.conversations.reply', 'support.canned_responses.manage')
    @ApiParam({ name: 'id', description: 'ID of the canned response (UUID).' })
    @ApiOperation({
        summary: 'Get a canned response',
        description: 'Returns one saved reply with its body, shortcut, category, scope, team, owner, macro actions and usage count. Answers `404` `canned_response_not_found` when it does not exist or is not visible to you.',
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.canned.findOne(ctx, id);
    }

    @Post()
    @RequireAnyPermission('support.conversations.reply', 'support.canned_responses.manage')
    @ApiOperation({
        summary: 'Create a canned response',
        description: [
            'Creates a saved reply. `PERSONAL` replies belong to you and only you see them; `TEAM` (needs `team_id`) and `ORGANIZATION` replies are shared and need `support.canned_responses.manage` (`403` `permission_denied`). The default scope is `ORGANIZATION` when you hold that permission and `PERSONAL` otherwise.',
            '',
            'Records an audit event and publishes `support.canned_response.created`. **Errors.** `400` `canned_team_required`; `404` `team_not_found`; `409` `canned_shortcut_taken`, or `409` `canned_shortcut_in_trash` when the reply holding the shortcut is in the trash.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateCannedResponseDto) {
        return this.canned.create(ctx, dto);
    }

    @Patch(':id')
    @RequireAnyPermission('support.conversations.reply', 'support.canned_responses.manage')
    @ApiParam({ name: 'id', description: 'ID of the canned response (UUID).' })
    @ApiOperation({
        summary: 'Update a canned response',
        description: 'Updates the fields you send and returns the reply. Only the owner can change a personal reply (`403` `canned_not_owner`); shared replies, and moving a reply to a shared scope, need `support.canned_responses.manage`. Moving it to `PERSONAL` makes you the owner. Records an audit event. Answers `409` `canned_shortcut_taken` or `canned_shortcut_in_trash` when the shortcut is in use.',
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCannedResponseDto) {
        return this.canned.update(ctx, id, dto);
    }

    @Delete(':id')
    @RequireAnyPermission('support.conversations.reply', 'support.canned_responses.manage')
    @ApiParam({ name: 'id', description: 'ID of the canned response (UUID).' })
    @ApiOperation({
        summary: 'Delete a canned response',
        description: 'Moves the saved reply to the Support trash, where it can be restored until the trash period ends. Its shortcut stays taken until the reply is permanently deleted. The same ownership rules as for updates apply.',
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.canned.remove(ctx, id);
    }

    @Post(':id/render')
    @RequirePermission('support.conversations.reply')
    @ApiParam({ name: 'id', description: 'ID of the canned response (UUID).' })
    @ApiOperation({
        summary: 'Render a canned response',
        description: [
            'Returns the body of the saved reply with its placeholders filled in for a conversation or ticket, plus its macro `actions`, ready to insert into a reply. Nothing is sent.',
            '',
            'Supported placeholders: `{{customer.name}}`, `{{customer.first_name}}` (both default to "there"), `{{ticket.reference}}` (the ticket, or the primary ticket of the conversation), `{{agent.name}}`, `{{agent.first_name}}` (you) and `{{organization.name}}`. Unknown placeholders are replaced with an empty string.',
            '',
            'The ticket or conversation must be one you can read (`support.tickets.read` / `support.conversations.read` within your scope); otherwise `404` `ticket_not_found` / `conversation_not_found`.',
        ].join('\n'),
    })
    render(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RenderCannedResponseDto) {
        return this.canned.render(ctx, id, dto);
    }
}
