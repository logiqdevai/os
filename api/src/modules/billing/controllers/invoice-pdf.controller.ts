import { Controller, Get, Param, StreamableFile, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { streamable } from '@/modules/files/utils/streamable.utils';
import { InvoicePdfService } from '../services/invoice-pdf.service';

/** 08 — invoice PDF (scope-checked through InvoicesService.findOne). */
@ApiTags('Billing · Invoices')
@ApiBearerAuth()
@Controller('finance')
@UseGuards(JwtGuard, PermissionsGuard)
export class InvoicePdfController {
    constructor(private readonly pdf: InvoicePdfService) { }

    @Get('invoices/:id/pdf')
    @RequirePermission('finance.invoices.read')
    @ApiOperation({
        summary: 'Download an invoice PDF',
        description: [
            'Returns the invoice as a PDF file with your organization branding: bill-to block, lines, totals, tax notes (including the reverse-charge note), payment instructions, online payment link, notes and footer.',
            '',
            'A finalized invoice is rendered once, stored in Files on the invoice and streamed from there afterwards (the `invoice.pdf_generated` audit event is recorded when it is stored). A draft is rendered on demand with a "Draft invoice" title and is never stored.',
            '',
            'Invoices outside your `finance.invoices.read` scope answer `404` `invoice_not_found`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the invoice (UUID) or its number, e.g. `INV-2026-0042`.' })
    async download(@CurrentOrg() ctx: OrgContext, @Param('id') id: string): Promise<StreamableFile> {
        return streamable(await this.pdf.download(ctx, id));
    }
}
