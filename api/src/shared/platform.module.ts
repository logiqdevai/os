import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from '@/core/databases/prisma/prisma.module';
import { AuthorizationService } from './authorization/authorization.service';
import { CredentialsService } from './authorization/credentials.service';
import { MfaRequirementService } from './authorization/mfa-requirement.service';
import { PermissionsGuard } from './authorization/guards/permissions.guard';
import { AuditService } from './audit/audit.service';
import { EventsService } from './events/events.service';
import { JwtGuard } from './guards/jwt.guard';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { McpToolPermissionsService } from '@/core/mcp/mcp-tool-permissions.service';
import { StarterDataRegistry } from './starter-data/starter-data.registry';
import { StarterDataService } from './starter-data/starter-data.service';
import { ActivityUndoRegistry } from './activity-undo/activity-undo.registry';
import { TrashRegistry } from './trash/trash.registry';
import { SearchRegistry } from './search/search.registry';
import { GlobalSearchService } from './search/search.service';
import { TrashService } from './trash/trash.service';
import { EmailBrandingService } from './email/email-branding.service';

/**
 * Cross-cutting platform services available to every feature module without importing:
 * authorization (01 §136), credentials, audit, event bus, MCP registry and MCP tool permissions, organization starter data, undoable activity, the shared trash, the email layout branding, and the guards.
 */
@Global()
@Module({
    imports: [PrismaModule, JwtModule.register({})],
    providers: [AuthorizationService, CredentialsService, MfaRequirementService, PermissionsGuard, JwtGuard, AuditService, EventsService, McpRegistry, McpToolPermissionsService, StarterDataRegistry, StarterDataService, ActivityUndoRegistry, TrashRegistry, TrashService, SearchRegistry, GlobalSearchService, EmailBrandingService],
    exports: [PrismaModule, JwtModule, AuthorizationService, CredentialsService, MfaRequirementService, PermissionsGuard, JwtGuard, AuditService, EventsService, McpRegistry, McpToolPermissionsService, StarterDataRegistry, StarterDataService, ActivityUndoRegistry, TrashRegistry, TrashService, SearchRegistry, GlobalSearchService, EmailBrandingService],
})
export class PlatformModule { }
