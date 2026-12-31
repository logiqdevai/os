import { Logger, Module } from '@nestjs/common';
import { EmailAuthService } from './services/email.service';
import { EmailAuthController } from './controllers/email.controller';
import { PasswordService } from './services/password.service';
import { PasswordController } from './controllers/password.controller';
import { PrismaModule } from '@/core/databases/prisma/prisma.module';
import { CreateJwtServiceModule } from '@/shared/utils/jwt/jwt.module';
import { ResendModule } from '@/integrations/notifications/resend/resend.module';
import { OrganizationSetupService } from './services/organization-setup.service';
import { SecurityPolicyModule } from '../admin/security/security-policy.module';
import { MfaModule } from './mfa/mfa.module';
import { MfaController } from './controllers/mfa.controller';
import { AccountController } from './controllers/account.controller';
import { ProfilePhotoService } from './services/profile-photo.service';
import { AccountAppearanceService } from './services/account-appearance.service';
import { AccountPreferencesService } from './services/account-preferences.service';
import { FilesModule } from '../files/files.module';
import { SsoAuthController } from './controllers/sso.controller';
import { SsoSignInService } from './sso/sso-sign-in.service';
import { SsoEnforcementService } from './sso/sso-enforcement.service';
import { SsoLogoutService } from './sso/sso-logout.service';
import { SsoAccessSyncService } from './sso/sso-access-sync.service';
import { OrganizationsModule } from '../admin/organizations/organizations.module';
import { AccountDeletionService } from './services/account-deletion.service';
import { AdminAccessService } from '../admin/shared/admin-access.service';

@Module({
  imports: [PrismaModule, CreateJwtServiceModule, ResendModule, SecurityPolicyModule, MfaModule, FilesModule, OrganizationsModule],
  providers: [EmailAuthService, ProfilePhotoService, AccountAppearanceService, AccountPreferencesService, PasswordService, OrganizationSetupService, SsoEnforcementService, SsoSignInService, SsoLogoutService, SsoAccessSyncService, AccountDeletionService, AdminAccessService, Logger],
  controllers: [EmailAuthController, AccountController, PasswordController, MfaController, SsoAuthController],
  exports: [OrganizationSetupService, EmailAuthService, SsoAccessSyncService],
})
export class AuthModule { }
