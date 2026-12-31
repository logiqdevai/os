import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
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
    @ApiOperation({
        summary: 'Get my encryption keys',
        description: [
            'Returns your active key set exactly as stored: the public agreement (X25519) and signing (Ed25519) keys, their `fingerprint`, the private keys sealed under your master key, and the master key wrapped once by your passphrase and once by your recovery key, with the KDF parameters for each. The server cannot open any of it; the client unwraps it locally.',
            '',
            'Also returns the organization `policy` (`enabled`, `allowed_kinds`), whether you may use encryption (`can_use`) and `last_revoked` (time and reason, `reset` or `admin_revoked`, of your most recently revoked key set). `key` is `null` until you set up encryption.',
            '',
            'Only people can hold keys: API keys and service accounts get `403` `encryption_person_required`.',
        ].join('\n'),
    })
    mine(@CurrentOrg() ctx: OrgContext) {
        return this.encryption.mine(ctx);
    }

    @Post('encryption/keys/me')
    @RequirePermission('messaging.encryption.use')
    @ApiOperation({
        summary: 'Set up or reset my encryption keys',
        description: [
            'Stores a key set generated in the client: raw 32-byte public keys (base64), the private keys sealed with AES-256-GCM under a random master key, and that master key wrapped by the passphrase (PBKDF2-SHA256) and by the recovery key (HKDF-SHA256). The server computes the `fingerprint` (SHA-256 over both public keys) that people compare as a safety code. Malformed public keys answer `400` `encryption_key_invalid`.',
            '',
            '**Reset.** If you already have an active key set, it is revoked and your verification marks are deleted. Every encrypted conversation you are in gets a system message asking members to compare safety codes again, and its conversation key is rotated by the next sender. Other members\' clients then share the epoch keys you held before with your new key set, so your history stays readable.',
            '',
            'Records the `messaging.encryption.keys_created` or `messaging.encryption.keys_reset` audit event and emits the event of the same name. People only (`403` `encryption_person_required`). Returns the same shape as getting your keys.',
        ].join('\n'),
    })
    register(@CurrentOrg() ctx: OrgContext, @Body(ZBody(RegisterKeysSchema)) dto: RegisterKeysInput) {
        return this.encryption.register(ctx, dto);
    }

    @Patch('encryption/keys/me')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({
        summary: 'Rewrap my master key',
        description: [
            'Changes your passphrase and/or issues a new recovery key. Send the master key wrapped again together with its KDF parameters, for the passphrase, the recovery key or both. Your keys themselves do not change, so conversations are not affected.',
            '',
            '`404` `encryption_not_set_up` without an active key set. Records the `messaging.encryption.passphrase_changed` and/or `messaging.encryption.recovery_key_regenerated` audit events. Returns the same shape as getting your keys.',
        ].join('\n'),
    })
    rewrap(@CurrentOrg() ctx: OrgContext, @Body(ZBody(RewrapKeysSchema)) dto: RewrapKeysInput) {
        return this.encryption.rewrap(ctx, dto);
    }

    @Post('encryption/keys/me/recovery-used')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({
        summary: 'Record use of my recovery key',
        description: 'Records the `messaging.encryption.recovery_used` audit event after your recovery key unlocked your keys on a device, so the use is traceable. Nothing else changes. `404` `encryption_not_set_up` without an active key set.',
    })
    recoveryUsed(@CurrentOrg() ctx: OrgContext) {
        return this.encryption.recoveryUsed(ctx);
    }

    @Get('encryption/keys')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({
        summary: 'List public keys',
        description: [
            'Returns public keys of people in your organization. `user_ids` returns each person\'s active key; `key_ids` returns specific keys, including revoked ones, for checking signatures made with older keys. Both take comma-separated UUIDs (up to 500 each); with neither the list is empty.',
            '',
            'Each key has `id`, `user_id`, `public_agreement_key`, `public_signing_key`, `fingerprint`, `status` and `created_at`.',
        ].join('\n'),
    })
    publicKeys(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(PublicKeysQuerySchema)) query: PublicKeysQuery) {
        return this.encryption.publicKeys(ctx, query);
    }

    @Get('encryption/status')
    @RequirePermission('messaging.encryption.manage')
    @ApiOperation({
        summary: 'List encryption setup status',
        description: 'For administrators: every active member of the organization, sorted by name, with their active key (`key_id`, `fingerprint`, `created_at`) or `null`, and the number of revoked key sets. Also returns the organization `policy` and a `summary` of how many members have set up encryption. No key material is included.',
    })
    status(@CurrentOrg() ctx: OrgContext) {
        return this.encryption.status(ctx);
    }

    @Get('encryption/verifications')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({
        summary: 'List my key verifications',
        description: 'Returns the safety-code verification marks you made: for each person the verified `subject_key_id` and `fingerprint`, the `verifier_key_id` and your `signature`. Marks are private to you. The client should check each signature with your own signing key and compare the fingerprint with the person\'s current key before showing them as verified.',
    })
    verifications(@CurrentOrg() ctx: OrgContext) {
        return this.encryption.verifications(ctx);
    }

    @Put('encryption/verifications/:userId')
    @RequirePermission('messaging.encryption.use')
    @ApiParam({ name: 'userId', description: 'User ID of the person whose key you verified (UUID).' })
    @ApiOperation({
        summary: "Verify a person's key",
        description: [
            'Records that you compared safety codes with this person and that their current key is the right one. Sign the string `lq-e2ee-verify|v1|<organization_id>|<user_id>|<key_id>|<fingerprint>` with your Ed25519 signing key and send the signature. A new mark replaces your earlier one for the same person.',
            '',
            '**Errors.** `409` `encryption_key_stale` when your own key is no longer the active one; `409` `encryption_subject_key_changed` when their key or fingerprint changed; `400` `encryption_signature_invalid`; `400` `encryption_verify_self`.',
            '',
            'Records the `messaging.encryption.key_verified` audit event. Returns all your marks.',
        ].join('\n'),
    })
    verify(@CurrentOrg() ctx: OrgContext, @Param('userId', ParseUUIDPipe) userId: string, @Body(ZBody(VerifyKeySchema)) dto: VerifyKeyInput) {
        return this.encryption.verify(ctx, userId, dto);
    }

    @Delete('encryption/verifications/:userId')
    @RequirePermission('messaging.messages.read')
    @ApiParam({ name: 'userId', description: 'User ID of the person whose verification mark you remove (UUID).' })
    @ApiOperation({
        summary: 'Remove a key verification',
        description: 'Deletes your verification mark for a person. Idempotent; records the `messaging.encryption.key_verification_removed` audit event when a mark existed. Returns all your remaining marks.',
    })
    unverify(@CurrentOrg() ctx: OrgContext, @Param('userId', ParseUUIDPipe) userId: string) {
        return this.encryption.unverify(ctx, userId);
    }

    @Delete('encryption/keys/:userId')
    @RequirePermission('messaging.encryption.manage')
    @ApiParam({ name: 'userId', description: 'User ID of the person whose key set is revoked (UUID).' })
    @ApiOperation({
        summary: "Revoke a person's encryption keys",
        description: [
            'Revokes a person\'s active key set, for example after a lost device or when they leave. They have to set up new keys before they can read new encrypted messages. Every encrypted conversation they are in gets a system message, and its conversation key is rotated by the next sender so the revoked key cannot read anything new. Messages encrypted earlier are not re-encrypted.',
            '',
            '`404` `encryption_key_not_found` when the person has no active key. Records the `messaging.encryption.key_revoked` audit event and emits the event of the same name.',
        ].join('\n'),
    })
    revoke(@CurrentOrg() ctx: OrgContext, @Param('userId', ParseUUIDPipe) userId: string) {
        return this.encryption.revoke(ctx, userId);
    }

    @Get('channels/:id/encryption')
    @RequirePermission('messaging.messages.read')
    @ApiParam({ name: 'id', description: 'ID of the channel or conversation (UUID).' })
    @ApiOperation({
        summary: 'Get the encryption state of a conversation',
        description: [
            'Returns everything a client needs to read and write encrypted messages in one conversation:',
            '',
            '- `is_encrypted`, `current_key_epoch`, `share_history_with_new_members`, `available` (organization policy and conversation kind allow encryption), `can_use`, `has_external_members`;',
            '- `rotation_required`: someone who holds the current key left or lost their key, so the next sender must start a new epoch;',
            '- `members` with their public keys, fingerprints and whether they hold the current key;',
            '- `my_envelopes`: the epoch keys sealed for you, with the wrapper\'s signing key and signature;',
            '- `pending`: key sets of members that still need envelopes, with the epochs they need.',
            '',
            'Anyone who can read the channel can call it; envelopes are only ever returned to their recipient.',
        ].join('\n'),
    })
    state(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.encryption.channelState(ctx, id);
    }

    @Post('channels/:id/encryption')
    @RequirePermission('messaging.encryption.use')
    @ApiParam({ name: 'id', description: 'ID of the channel or conversation (UUID).' })
    @ApiOperation({
        summary: 'Turn on end-to-end encryption',
        description: [
            'Encrypts a whole conversation from now on; earlier messages stay as they are. In channels only owners and admins (or `messaging.channels.manage`) can do this; in direct and group messages any participant can. The conversation kind must be allowed by the organization policy (`403` `encryption_disabled` or `encryption_kind_not_allowed`), and guests or external participants block it (`403` `ENCRYPTION_GUESTS_NOT_SUPPORTED`). People only.',
            '',
            'Afterwards only encrypted messages are accepted, so API keys, agents and integrations can no longer post. A member\'s client must start the first key epoch before the first encrypted message. `share_history_with_new_members` controls whether people added later receive earlier keys.',
            '',
            'Already encrypted conversations are returned unchanged. Posts a system message, records the `messaging.channel.encryption_enabled` audit event and emits the event of the same name. Returns the channel.',
        ].join('\n'),
    })
    enable(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(EnableEncryptionSchema)) dto: EnableEncryptionInput) {
        return this.channels.enableEncryption(ctx, id, dto);
    }

    @Delete('channels/:id/encryption')
    @RequirePermission('messaging.encryption.use')
    @ApiParam({ name: 'id', description: 'ID of the channel or conversation (UUID).' })
    @ApiOperation({
        summary: 'Turn off end-to-end encryption',
        description: [
            'Stops encrypting a conversation: new messages are plain text. Earlier encrypted messages stay encrypted and readable by the members who hold the keys; the keys are kept, so turning encryption on again continues with them. The same people who may turn encryption on may turn it off; the organization policy does not block this.',
            '',
            'In channels, encrypted drafts are deleted and scheduled encrypted messages will fail with `encryption_turned_off`. Direct messages can still encrypt single messages.',
            '',
            'Plain conversations are returned unchanged. Posts a system message, records the `messaging.channel.encryption_disabled` audit event and emits the event of the same name. Returns the channel.',
        ].join('\n'),
    })
    disable(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.channels.disableEncryption(ctx, id);
    }

    @Post('channels/:id/keys/epochs')
    @RequirePermission('messaging.encryption.use')
    @ApiParam({ name: 'id', description: 'ID of the channel or conversation (UUID).' })
    @ApiOperation({
        summary: 'Start a new conversation key epoch',
        description: [
            'Stores a new conversation key generated in the client. Send `epoch` = the current epoch + 1 and exactly one envelope per active key set of the members: the key sealed to each recipient\'s X25519 public key with an ephemeral key, signed with your signing key. The server never sees the key itself.',
            '',
            'Allowed when the conversation has no key yet (epoch 1) or when `rotation_required` is true. Direct messages can start keys without being fully encrypted, for single encrypted messages.',
            '',
            '**Errors.** `409` `key_epoch_conflict` when someone else rotated first (reload and retry); `409` `key_rotation_not_needed`; `400` `key_envelopes_mismatch` when the envelopes do not match the current members exactly; `400` `encryption_not_set_up`; `400` `encryption_not_enabled` for channels without encryption; `403` `ENCRYPTION_GUESTS_NOT_SUPPORTED`; `403` `channel_archived`.',
            '',
            'Records the `messaging.channel.key_rotated` audit event and pushes `encryption.updated` to members. Returns the conversation\'s encryption state.',
        ].join('\n'),
    })
    createEpoch(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(CreateEpochSchema)) dto: CreateEpochInput) {
        return this.encryption.createEpoch(ctx, id, dto);
    }

    @Post('channels/:id/keys/envelopes')
    @RequirePermission('messaging.encryption.use')
    @ApiParam({ name: 'id', description: 'ID of the channel or conversation (UUID).' })
    @ApiOperation({
        summary: 'Share conversation keys with members',
        description: [
            'Uploads envelopes for members listed as `pending` in the conversation\'s encryption state: new members, and members who reset their keys and need earlier epochs back. Clients usually do this automatically in the background.',
            '',
            'An envelope is accepted only when its recipient needs that epoch and you hold the epoch yourself; anything else is ignored without an error. Returns `added` and `ignored` counts, and records the `messaging.channel.keys_shared` audit event when anything was added.',
        ].join('\n'),
    })
    addEnvelopes(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(AddEnvelopesSchema)) dto: AddEnvelopesInput) {
        return this.encryption.addEnvelopes(ctx, id, dto);
    }
}
