import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { CrmNotesService } from './notes.service';
import { CreateNoteDto, NoteQuery, NoteQuerySchema, UpdateNoteDto } from './dto/note.dto';

const ANY_READ = ['crm.companies.read', 'crm.contacts.read', 'crm.leads.read', 'crm.deals.read'];
const ANY_UPDATE = ['crm.companies.update', 'crm.contacts.update', 'crm.leads.update', 'crm.deals.update'];

/** The service checks the parent record's own read/update key and scope (02 §16). */
@ApiTags('CRM · Notes')
@ApiBearerAuth()
@Controller('crm/notes')
@UseGuards(JwtGuard, PermissionsGuard)
export class CrmNotesController {
    constructor(private readonly notes: CrmNotesService) { }

    @Get()
    @RequireAnyPermission(...ANY_READ)
    @ApiOperation({
        summary: 'List notes of a record',
        description: [
            'Returns up to 200 notes on one company, contact, lead or deal, pinned notes first, then newest first. You need the read permission of that record type (for example `crm.deals.read`) and the record must be in your scope.',
            '',
            'Private notes are included only when you wrote them or hold `crm.notes.private.read`. Each note carries its author, `edit_count` and `can_edit` (whether you are the author).',
            '',
            '**Errors.** `403` `permission_denied` without the record read permission; `404` `record_not_found` when the record does not exist or is outside your scope.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(NoteQuerySchema)) query: NoteQuery) {
        return this.notes.findAll(ctx, query);
    }

    @Post()
    @RequireAnyPermission(...ANY_UPDATE)
    @ApiOperation({
        summary: 'Create a note',
        description: [
            'Adds a Markdown note to a company, contact, lead or deal. You need the update permission of that record type (for example `crm.companies.update`) and the record must be in your scope. You become the author.',
            '',
            'Mentioned teammates in `mentions` are notified through the `crm.note.mentioned` event. Creating a note records an audit event and publishes `crm.note.created`; public notes also appear in the activity feed.',
            '',
            '**Errors.** `403` `permission_denied`; `404` `record_not_found`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateNoteDto) {
        return this.notes.create(ctx, dto);
    }

    @Patch(':id')
    @RequireAnyPermission(...ANY_UPDATE)
    @ApiOperation({
        summary: 'Update a note',
        description: [
            'Edits a note you wrote. When `body` changes, the previous text is kept in the edit history, `edited_at` is set and `edit_count` grows. Newly added mentions are notified.',
            '',
            '**Errors.** `403` `note_not_author` when you are not the author; `404` `note_not_found`; `403` `permission_denied` or `404` `record_not_found` when you can no longer update the record.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the note (UUID).' })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateNoteDto) {
        return this.notes.update(ctx, id, dto);
    }

    @Delete(':id')
    @RequireAnyPermission(...ANY_UPDATE)
    @ApiOperation({
        summary: 'Delete a note',
        description: [
            "Moves the note to the CRM trash and returns `{ id, trashed, purge_at }`. It can be restored until `purge_at`, as long as its record is not in the trash. The author can delete their own notes; other people's notes need the delete permission of the record type (for example `crm.deals.delete`).",
            '',
            '**Errors.** `403` `note_not_author`; `404` `note_not_found`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the note (UUID).' })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.notes.remove(ctx, id);
    }
}
