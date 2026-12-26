import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CommProviderService } from './comm-provider.service';
import { OrgMailService } from './org-mail.service';

/**
 * Email/SMS provider resolution (the organization's IntegrationConnections) without the rest of the Communication Center,
 * so modules that only send one-off emails (invitations, proposals, contracts) do not import CommunicationsModule.
 */
@Module({
    imports: [ConfigModule],
    providers: [CommProviderService, OrgMailService],
    exports: [CommProviderService, OrgMailService],
})
export class OrgMailModule { }
