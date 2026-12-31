import { Module } from '@nestjs/common';
import { OrganizationController } from './organization.controller';
import { OrganizationService } from './organization.service';
import { FilesModule } from '../../files/files.module';
import { OrganizationLogoService } from './organization-logo.service';
import { OrganizationMcp } from './organization.mcp';
import { OrganizationsModule } from '../organizations/organizations.module';

@Module({
    imports: [FilesModule, OrganizationsModule],
    controllers: [OrganizationController],
    providers: [OrganizationService, OrganizationLogoService, OrganizationMcp],
})
export class OrganizationModule { }
