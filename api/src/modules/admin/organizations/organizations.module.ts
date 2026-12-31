import { Module } from '@nestjs/common';
import { FilesModule } from '../../files/files.module';
import { InvitationsModule } from '../invitations/invitations.module';
import { OrganizationsController } from './organizations.controller';
import { OrganizationsService } from './organizations.service';
import { OrganizationCopyEngine } from './copy/organization-copy.engine';
import { OrganizationCopyService } from './copy/organization-copy.service';
import { OrganizationCopyProcessor } from './copy/organization-copy.processor';
import { OrganizationRemovalService } from './removal/organization-removal.service';
import { OrganizationFilesPurgeProcessor } from './removal/organization-files-purge.processor';

/** The user's organizations, creating one from an existing one and removing one (01 §25–26, §103, §149). Auth uses the copy and removal services. */
@Module({
    imports: [FilesModule, InvitationsModule],
    controllers: [OrganizationsController],
    providers: [OrganizationsService, OrganizationCopyEngine, OrganizationCopyService, OrganizationCopyProcessor, OrganizationRemovalService, OrganizationFilesPurgeProcessor],
    exports: [OrganizationCopyService, OrganizationRemovalService],
})
export class OrganizationsModule { }
