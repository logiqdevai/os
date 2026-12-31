import { Body, Controller, Get, Header, Param, Post, Req, StreamableFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { Public } from '@/shared/authorization/decorators/require-permission.decorator';
import { DocumentsService } from '../services/documents.service';
import { SharesService } from '../services/shares.service';
import { ShareAccessDto } from '../dto/shares.dto';
import { BigIntInterceptor } from '../utils/serialize.utils';
import { streamable } from '../utils/streamable.utils';

const SHARE_TOKEN = { name: 'token', description: 'Secret link token from the share URL (the last path segment of `share_url`).' };

/**
 * Credential-less endpoints: signed download tokens (issued by the authenticated API) and share links.
 * Possession of the signed token / link token is the authorization; everything is re-checked on every request.
 */
@ApiTags('Public · Files')
@Controller('files/public')
@UseGuards(JwtGuard)
@UseInterceptors(BigIntInterceptor)
export class PublicFilesController {
    constructor(
        private readonly documents: DocumentsService,
        private readonly shares: SharesService,
    ) { }

    @Get('download/:token')
    @Public()
    @Header('X-Content-Type-Options', 'nosniff')
    @Header('Cache-Control', 'private, no-store')
    @Header('Referrer-Policy', 'no-referrer')
    @ApiParam({ name: 'token', description: 'Signed download token, as contained in a `path` returned by Create a signed download URL, Get a document preview or Open a share link.' })
    @ApiOperation({
        summary: 'Download a file with a signed token',
        description: [
            'Streams a file without authentication. The signed token in the URL is the authorization: it names one version, whether to show it inline or download it, and when it expires. You normally do not build this URL yourself; use the `path` returned by the authenticated endpoints or by Open a share link.',
            '',
            'Every request re-checks the file: `404` `download_link_invalid` for an expired or tampered token, and `404` `file_not_found` when the document is in the trash or the version is unavailable.',
            '',
            'Tokens issued through a share link also re-check the share: `404` `share_inactive` once it is revoked or expired, and for downloads `403` `share_download_disabled` or `403` `share_download_limit`. Each share download is counted and audited. HTML, SVG, XML and scripts are always served as downloads.',
            '',
            'When the share (or the document) requires a watermark, PDFs and PNG/JPEG images are served as a PDF stamped with the organization, the recipient and the date; other file types return `403` `share_watermark_unsupported`, and a file that cannot be read (for example an encrypted PDF) returns `409` `share_watermark_failed`.',
        ].join('\n'),
    })
    async download(@Param('token') token: string): Promise<StreamableFile> {
        return streamable(await this.documents.streamByToken(token));
    }

    @Get('shares/:token')
    @Public()
    @ApiParam(SHARE_TOKEN)
    @ApiOperation({
        summary: 'Get a share link',
        description: [
            'Returns what a share page shows before the file is opened: the organization name and logo, whether it is a `document` or `folder`, its title, `requires_password`, `allow_download`, `expires_at`, the message and the recipient name. It gives no file access and does not count as an open.',
            '',
            'Returns `404` `share_not_found` (unknown or revoked), `share_expired` or `share_item_gone` (shared item in the trash), and `403` `share_access_limit` when the maximum number of opens is reached.',
        ].join('\n'),
    })
    resolve(@Param('token') token: string) {
        return this.shares.resolvePublic(token);
    }

    @Post('shares/:token/access')
    @Public()
    @ApiParam(SHARE_TOKEN)
    @ApiOperation({
        summary: 'Open a share link',
        description: [
            'Opens a share link and returns the shared files with signed paths. Send `password` when the link requires one.',
            '',
            'Each file has a `preview_path` (inline) and, when downloads are allowed, a `download_path`. With a watermarked share, `watermarked` is true and files that cannot be watermarked come back with `watermark_unsupported: true` and no paths; both are relative to the API base URL and expire at `links_expire_at`. A shared document returns one file (its pinned version when the share pins one); a shared folder returns up to 200 active documents directly in that folder, sorted by title.',
            '',
            'A successful open increases the open count and records a `document.share_opened` audit event. Wrong passwords return `401` `share_password_invalid` and are audited; after 10 wrong attempts per link or 50 per IP address within 15 minutes the API answers `429` `rate_limited`. The same `404`/`403` errors as Get a share link apply.',
        ].join('\n'),
    })
    access(@Param('token') token: string, @Body() dto: ShareAccessDto, @Req() req: Request) {
        return this.shares.accessPublic(token, dto.password, { ip: req.ip ?? null });
    }
}
