import { Module } from '@nestjs/common';
import { SsoController } from './sso.controller';
import { SsoService } from './sso.service';
import { SsoMcp } from './sso.mcp';
import { AdminAccessService } from '../shared/admin-access.service';
import { AuthModule } from '../../auth/auth.module';
import { ScimController } from './scim/scim.controller';
import { ScimService } from './scim/scim.service';
import { ScimAuthGuard } from './scim/scim-auth.guard';

@Module({
    imports: [AuthModule],
    controllers: [SsoController, ScimController],
    providers: [SsoService, SsoMcp, AdminAccessService, ScimService, ScimAuthGuard],
    exports: [SsoService],
})
export class SsoModule { }
