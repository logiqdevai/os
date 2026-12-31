import { Module } from '@nestjs/common';
import { OrgMailModule } from '@/modules/communications/delivery/org-mail.module';
import { InvitationsController } from './invitations.controller';
import { InvitationsService } from './invitations.service';
import { InvitationsMcp } from './invitations.mcp';
import { AdminAccessService } from '../shared/admin-access.service';

@Module({
    imports: [OrgMailModule],
    controllers: [InvitationsController],
    providers: [InvitationsService, InvitationsMcp, AdminAccessService],
    exports: [InvitationsService],
})
export class InvitationsModule { }
