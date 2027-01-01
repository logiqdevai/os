import { Module } from '@nestjs/common';
import { FinanceApprovalsModule } from '@/modules/finance-approvals/finance-approvals.module';
import { LedgerModule } from '@/modules/ledger/ledger.module';
import { PaymentsIntegrationModule } from '@/integrations/payments/payments-integration.module';
import { PaymentWebhooksController } from './controllers/payment-webhooks.controller';
import { CatalogService } from './services/catalog.service';
import { BillingProfilesService } from './services/billing-profiles.service';
import { InvoicesService } from './services/invoices.service';
import { InvoiceTimeService } from './services/invoice-time.service';
import { TimeModule } from '@/modules/time/time.module';
import { PaymentsService } from './services/payments.service';
import { SubscriptionsService } from './services/subscriptions.service';
import { ProviderGatewayService } from './services/provider-gateway.service';
import { PaymentProvidersService } from './services/payment-providers.service';
import { BillingSetupService } from './services/billing-setup.service';
import { FinanceReportsService } from './services/finance-reports.service';
import { BillingMcp } from './billing.mcp';
import { InvoicePdfController } from './controllers/invoice-pdf.controller';
import { InvoicePdfService } from './services/invoice-pdf.service';
import { PdfModule } from '@/shared/services/pdf/pdf.module';
import { BillingStarterData } from './billing.starter-data';
import { BillingTrash } from './billing.trash';
import { BillingSearch } from './billing.search';
import { FilesModule } from '@/modules/files/files.module';
import { CatalogController } from './controllers/catalog.controller';
import { InvoicesController } from './controllers/invoices.controller';
import { PaymentsController } from './controllers/payments.controller';
import { BillingSetupController } from './controllers/billing-setup.controller';

/**
 * 08 Financial Management & Payment Providers (docs/features/08-financial-management-stripe-integration.md).
 * Bills and collects; every invoice / payment change re-derives its 09 income record (LedgerModule).
 */
@Module({
    imports: [FinanceApprovalsModule, LedgerModule, PaymentsIntegrationModule, FilesModule, PdfModule, TimeModule],
    controllers: [CatalogController, InvoicesController, PaymentsController, BillingSetupController, PaymentWebhooksController, InvoicePdfController],
    providers: [CatalogService, BillingProfilesService, InvoicesService, InvoiceTimeService, PaymentsService, SubscriptionsService, ProviderGatewayService, PaymentProvidersService, BillingSetupService, FinanceReportsService, BillingMcp, BillingStarterData, BillingTrash, BillingSearch, InvoicePdfService],
    exports: [CatalogService, BillingProfilesService, InvoicesService, PaymentsService, SubscriptionsService],
})
export class BillingModule { }
