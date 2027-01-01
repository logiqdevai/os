import { Module } from '@nestjs/common';
import { OrgMailModule } from '@/modules/communications/delivery/org-mail.module';
import { SupportModule } from '@/modules/support/support.module';
import { PortalGuard } from './common/portal.guard';
import { PortalInvitationsService } from './common/portal-invitations.service';
import { PortalAdminService } from './admin/portal-admin.service';
import { PortalAdminController } from './admin/portal-admin.controller';
import { PortalCustomerService } from './customer/portal-customer.service';
import { PortalCustomerController } from './customer/portal-customer.controller';
import { PortalMcp } from './portal.mcp';
import { PortalAdminMcp } from './admin/portal-admin.mcp';
import { FilesModule } from '@/modules/files/files.module';
import { ProposalsModule } from '@/modules/proposals/proposals.module';
import { ContractsModule } from '@/modules/contracts/contracts.module';
import { PortalActionsService } from './customer/portal-actions.service';
import { PortalActionsController } from './customer/portal-actions.controller';
import { PortalSessionController } from './customer/portal-session.controller';
import { PortalLiveGateway } from './customer/portal-live.gateway';

/** 07 Customer portal: agency administration (/portal/admin) and the customer-facing API (/portal). */
@Module({
    imports: [OrgMailModule, SupportModule, FilesModule, ProposalsModule, ContractsModule],
    controllers: [PortalAdminController, PortalSessionController, PortalCustomerController, PortalActionsController],
    providers: [PortalGuard, PortalInvitationsService, PortalAdminService, PortalCustomerService, PortalMcp, PortalAdminMcp, PortalActionsService, PortalLiveGateway],
})
export class PortalModule { }
