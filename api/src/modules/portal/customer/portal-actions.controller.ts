import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { streamable } from '@/modules/files/utils/streamable.utils';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiHeader, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import type { IncomingFile } from '@/modules/files/interfaces/documents.interface';
import { PortalGuard } from '../common/portal.guard';
import { CurrentPortal, PortalContext, PortalMember, RequirePortalPermission } from '../common/portal-context';
import {
    PortalActionsService,
} from './portal-actions.service';
import { PortalNotificationPreferences, PortalNotificationPreferencesSchema, PortalUploadFields, PortalUploadFieldsSchema } from './dto/portal-actions.dto';

/** Portal uploads are capped lower than agency uploads (Files still applies the organization's type and quota rules). */
const PORTAL_MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

/**
 * Customer portal actions that hand off to other modules: document upload (17), proposal acceptance (03),
 * contract signing (04) and the portal user's notification preferences (14). Guards: JwtGuard → PortalGuard.
 */
@ApiTags('Client portal · Customer')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Portal-Membership-Id', required: false, description: 'Portal membership to act as, from the portal memberships endpoint. Required when your account can open more than one company; otherwise the only active membership is used.' })
@Controller('portal')
@UseGuards(JwtGuard, PortalGuard)
export class PortalActionsController {
    constructor(private readonly actions: PortalActionsService) { }

    @Post('documents')
    @RequirePortalPermission('portal.documents.upload')
    @ApiConsumes('multipart/form-data')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: PORTAL_MAX_UPLOAD_BYTES, files: 1 } }))
    @ApiBody({ description: 'Multipart form: the file plus optional metadata.', schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary', description: 'The file to upload (up to 50 MB).' }, title: { type: 'string', maxLength: 255, description: 'Document title; defaults to the file name.' }, project_id: { type: 'string', format: 'uuid', description: 'One of your visible projects to file it under.' }, description: { type: 'string', maxLength: 2000, description: 'Short description of the file.' } } } })
    @ApiOperation({
        summary: 'Upload a document',
        description: "Uploads a file to your company's shared folder as `multipart/form-data`, with the file in `file` and optional `title`, `project_id` (one of your visible projects) and `description` fields. Files up to 50 MB are accepted, and the agency's file type and storage rules apply. The document is visible to your company, the agency sees the upload in its activity feed, and `portal.document.uploaded` is recorded. Returns the new document's `id`, `title`, `filename`, `size` and `created_at`. Requires `portal.documents.upload`. Returns `403` `portal_feature_disabled` when the documents area is switched off for your company.",
    })
    upload(@CurrentPortal() p: PortalContext, @UploadedFile() file: IncomingFile, @Body(new ZodValidationPipe(PortalUploadFieldsSchema)) fields: PortalUploadFields) {
        return this.actions.uploadDocument(p, file, fields);
    }

    @Get('documents/:id/download')
    @RequirePortalPermission('portal.documents.read')
    @ApiParam({ name: 'id', description: 'ID of the document (UUID).' })
    @ApiOperation({
        summary: 'Get a document download link',
        description: 'Returns a signed, short-lived download `path` for a document shared with your company or one of your visible projects, with `expires_at`, `filename`, `mimetype` and `size_bytes`. The download is recorded as `portal.document.downloaded`. Requires `portal.documents.read`. `404` `document_not_found`.',
    })
    download(@CurrentPortal() p: PortalContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.actions.documentDownload(p, id);
    }

    @Post('proposals/:id/open')
    @RequirePortalPermission('portal.proposals.accept')
    @ApiParam({ name: 'id', description: 'ID of the proposal (UUID).' })
    @ApiOperation({
        summary: 'Open a proposal for acceptance',
        description: "Issues a personal link to the proposal's customer page, where it can be reviewed and accepted with the acceptance evidence kept by the agency. Returns `path` (`/p/<token>`) and the full `url`; links already emailed to your company keep working. For proposals protected by email verification, access is granted because you are signed in. Requires `portal.proposals.accept`. `404` `proposal_not_found`, `409` `proposal_not_open`.",
    })
    proposalLink(@CurrentPortal() p: PortalContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.actions.proposalLink(p, id);
    }

    @Get('proposals/:id/pdf')
    @RequirePortalPermission('portal.proposals.read')
    @ApiParam({ name: 'id', description: 'ID of the proposal (UUID).' })
    @ApiOperation({
        summary: 'Download a proposal PDF',
        description: 'Returns the PDF of the proposal version that was sent to your company. The download is recorded as `portal.proposal.downloaded`. Requires `portal.proposals.read`. `404` `proposal_not_found`. Returns `403` `portal_feature_disabled` when the proposals area is switched off for your company.',
    })
    async proposalPdf(@CurrentPortal() p: PortalContext, @Param('id', ParseUUIDPipe) id: string): Promise<StreamableFile> {
        return streamable(await this.actions.proposalPdf(p, id));
    }

    @Get('contracts/:id/pdf')
    @RequirePortalPermission('portal.contracts.read')
    @ApiParam({ name: 'id', description: 'ID of the contract (UUID).' })
    @ApiOperation({
        summary: 'Download a contract PDF',
        description: 'Returns the PDF of the contract version shared with you: the signed document once everyone has signed, otherwise rendered on demand. The download is recorded as `portal.contract.downloaded`. Requires `portal.contracts.read`. `404` `contract_not_found`, `409` `contract_document_not_shared` when no version was shared yet.',
    })
    async contractPdf(@CurrentPortal() p: PortalContext, @Param('id', ParseUUIDPipe) id: string): Promise<StreamableFile> {
        return streamable(await this.actions.contractPdf(p, id));
    }

    @Post('contracts/:id/sign')
    @RequirePortalPermission('portal.contracts.sign')
    @ApiParam({ name: 'id', description: 'ID of the contract (UUID).' })
    @ApiOperation({
        summary: 'Get a contract signing link',
        description: "Issues a fresh signing link when you are one of the contract's signers and it is your turn. Returns `path` (`/sign/<token>`) and the full `url` of the signing page, where the signature evidence is captured. Requires `portal.contracts.sign`. **Errors.** `404` `contract_not_found`, `409` `signature_request_closed`, `not_a_signer`, `signer_finished` or `signing_waiting` (another signer goes first).",
    })
    signLink(@CurrentPortal() p: PortalContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.actions.contractSigningLink(p, id);
    }

    @Get('notification-preferences')
    @PortalMember()
    @ApiOperation({
        summary: 'Get your notification preferences',
        description: 'Returns your portal notification settings: `email_enabled`, `in_app_enabled`, `digest_frequency` (default `IMMEDIATE`), whether the agency sends email at all (`email_available`), and the `topics` you can switch off (requests, projects, proposals, contracts, invoices, documents), limited to the portal areas switched on for your company. Everything is on by default.',
    })
    preferences(@CurrentPortal() p: PortalContext) {
        return this.actions.notificationPreferences(p);
    }

    @Patch('notification-preferences')
    @PortalMember()
    @ApiOperation({
        summary: 'Update your notification preferences',
        description: 'Changes the fields you send: the email and in-app switches, the digest frequency, and individual `topics` by module (topics outside the portal list are ignored). Returns the updated preferences and records `notification.preferences_updated`.',
    })
    updatePreferences(@CurrentPortal() p: PortalContext, @Body(new ZodValidationPipe(PortalNotificationPreferencesSchema)) dto: PortalNotificationPreferences) {
        return this.actions.updateNotificationPreferences(p, dto);
    }
}
