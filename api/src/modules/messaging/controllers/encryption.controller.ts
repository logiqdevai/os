import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { ZBody } from '@/modules/finance-shared/zod-body.pipe';
import {
    AddEnvelopesInput, AddEnvelopesSchema, CreateEpochInput, CreateEpochSchema, EnableEncryptionInput, EnableEncryptionSchema, PublicKeysQuery, PublicKeysQuerySchema,
    RegisterKeysInput, RegisterKeysSchema, RewrapKeysInput, RewrapKeysSchema, VerifyKeyInput, VerifyKeySchema,
} from '../dto/encryption.dto';
import { MessagingEncryptionService } from '../services/encryption.service';
import { ChannelsService } from '../services/channels.service';

/**
 * 12 §56 End-to-end encryption. Keys are created, opened and used in the browser; these endpoints store public keys,
 * wrapped keys and envelopes. Reading needs only `messaging.messages.read` (plus a key); setting up keys, turning
 * encryption on and sharing keys need `messaging.encryption.use`; policy and revoking need `messaging.encryption.manage`.
 * Key material endpoints accept people only — never API keys or service accounts.
 */
@ApiTags('Messaging · End-to-end encryption')
@ApiBearerAuth()
@Controller('messaging')
@UseGuards(JwtGuard, PermissionsGuard)
export class MessagingEncryptionController {
    constructor(
        private readonly encryption: MessagingEncryptionService,
        private readonly channels: ChannelsService,
    ) { }

    @Get('encryption/keys/me')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'My key set (still wrapped by my passphrase / recovery key) and the organization encryption policy' })
    mine(@CurrentOrg() ctx: OrgContext) {
        return this.encryption.mine(ctx);
    }

    @Post('encryption/keys/me')
    @RequirePermission('messaging.encryption.use')
    @ApiOperation({ summary: 'Set up my key set, or reset it (the active one is revoked)' })
    register(@CurrentOrg() ctx: OrgContext, @Body(ZBody(RegisterKeysSchema)) dto: RegisterKeysInput) {
        return this.encryption.register(ctx, dto);
    }

    @Patch('encryption/keys/me')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Change my passphrase or issue a new recovery key (the master key is wrapped again)' })
    rewrap(@CurrentOrg() ctx: OrgContext, @Body(ZBody(RewrapKeysSchema)) dto: RewrapKeysInput) {
        return this.encryption.rewrap(ctx, dto);
    }

    @Post('encryption/keys/me/recovery-used')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Record that my recovery key unlocked my keys on a device (audit)' })
    recoveryUsed(@CurrentOrg() ctx: OrgContext) {
        return this.encryption.recoveryUsed(ctx);
    }

    @Get('encryption/keys')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Public keys and fingerprints: active ones by user_ids, any by key_ids (comma separated)' })
    publicKeys(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(PublicKeysQuerySchema)) query: PublicKeysQuery) {
        return this.encryption.publicKeys(ctx, query);
    }

    @Get('encryption/status')
    @RequirePermission('messaging.encryption.manage')
    @ApiOperation({ summary: 'Who has set up encryption (no key material)' })
    status(@CurrentOrg() ctx: OrgContext) {
        return this.encryption.status(ctx);
    }

    @Get('encryption/verifications')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'My safety-code verification marks (signed by my key; private to me)' })
    verifications(@CurrentOrg() ctx: OrgContext) {
        return this.encryption.verifications(ctx);
    }

    @Put('encryption/verifications/:userId')
    @RequirePermission('messaging.encryption.use')
    @ApiOperation({ summary: "Mark a person's current key as verified (I compared safety codes with them)" })
    verify(@CurrentOrg() ctx: OrgContext, @Param('userId', ParseUUIDPipe) userId: string, @Body(ZBody(VerifyKeySchema)) dto: VerifyKeyInput) {
        return this.encryption.verify(ctx, userId, dto);
    }

    @Delete('encryption/verifications/:userId')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Remove my verification mark for a person' })
    unverify(@CurrentOrg() ctx: OrgContext, @Param('userId', ParseUUIDPipe) userId: string) {
        return this.encryption.unverify(ctx, userId);
    }

    @Delete('encryption/keys/:userId')
    @RequirePermission('messaging.encryption.manage')
    @ApiOperation({ summary: "Revoke a person's key set (lost device, offboarding); their conversations rotate keys" })
    revoke(@CurrentOrg() ctx: OrgContext, @Param('userId', ParseUUIDPipe) userId: string) {
        return this.encryption.revoke(ctx, userId);
    }

    @Get('channels/:id/encryption')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Key state of a conversation: my envelopes, members and safety codes, rotation due, envelopes still to share' })
    state(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.encryption.channelState(ctx, id);
    }

    @Post('channels/:id/encryption')
    @RequirePermission('messaging.encryption.use')
    @ApiOperation({ summary: 'Turn on end-to-end encryption for the whole conversation' })
    enable(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(EnableEncryptionSchema)) dto: EnableEncryptionInput) {
        return this.channels.enableEncryption(ctx, id, dto);
    }

    @Delete('channels/:id/encryption')
    @RequirePermission('messaging.encryption.use')
    @ApiOperation({ summary: 'Turn off end-to-end encryption: new messages are plain; earlier encrypted messages stay encrypted' })
    disable(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.channels.disableEncryption(ctx, id);
    }

    @Post('channels/:id/keys/epochs')
    @RequirePermission('messaging.encryption.use')
    @ApiOperation({ summary: 'Start the next conversation key epoch with one envelope per member key set' })
    createEpoch(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(CreateEpochSchema)) dto: CreateEpochInput) {
        return this.encryption.createEpoch(ctx, id, dto);
    }

    @Post('channels/:id/keys/envelopes')
    @RequirePermission('messaging.encryption.use')
    @ApiOperation({ summary: 'Share epoch keys with members who still need them (new members, history restore)' })
    addEnvelopes(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(AddEnvelopesSchema)) dto: AddEnvelopesInput) {
        return this.encryption.addEnvelopes(ctx, id, dto);
    }
}
