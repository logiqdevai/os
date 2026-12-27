import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { Channel, ChannelKeyEpochReason, ChannelKind, ChannelMember, ChannelMemberRole, MessagingKeyStatus, ModuleKey, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { AddEnvelopesInput, CreateEpochInput, PublicKeysQuery, RegisterKeysInput, RewrapKeysInput, VerifyKeyInput } from '../dto/encryption.dto';
import { isRawPublicKey, keyFingerprint, verificationSigningInput, verifyEd25519 } from '../utils/e2ee.utils';
import { ACTIVE_MEMBER, DM_KINDS, MessagingAccessService, USER_PUBLIC_SELECT, personName } from './messaging-access.service';
import { MessagingRealtimeService } from './messaging-realtime.service';

/** Conversation kinds that can be end-to-end encrypted at all (the organization may narrow this list). */
export const ENCRYPTABLE_KINDS: ChannelKind[] = [ChannelKind.PRIVATE, ChannelKind.PROJECT, ChannelKind.DIRECT, ChannelKind.GROUP_DIRECT];
export const DEFAULT_ENCRYPTION_KINDS = ENCRYPTABLE_KINDS;

const PUBLIC_KEY_SELECT = { id: true, user_id: true, public_agreement_key: true, public_signing_key: true, fingerprint: true, status: true, created_at: true } as const;

/** Encrypted content a message or draft carries (validated by the DTO). */
export interface EncryptedInput {
    ciphertext: string;
    iv: string;
    epoch: number;
    sender_key_id?: string;
}

interface MemberUser {
    user_id: string;
    membership_id: string | null;
    name: string;
    /** Guest or external participant: cannot take part in encrypted conversations yet (12 §56). */
    external: boolean;
}

/**
 * 12 §56 End-to-end encryption. The server keeps public keys, wrapped (sealed) keys and ciphertext and enforces who may
 * hold and share keys — it can never decrypt. Keys belong to the User (per organization), so portal users and guests can
 * hold them later; in this version guests and external members are kept out of encrypted conversations.
 *
 * Conversation keys come in epochs. Epoch 1 starts when encryption begins; a new epoch is needed (`rotation_required`)
 * once anyone who holds the current epoch is no longer an active member or their key was revoked. The next sender's
 * browser creates it for the remaining members. New members and members who reset their keys get envelopes from any
 * other member's browser (`pending`), automatically in the background.
 */
@Injectable()
export class MessagingEncryptionService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly access: MessagingAccessService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly realtime: MessagingRealtimeService,
        private readonly moduleRef: ModuleRef,
    ) { }

    // ------------------------------------------------------------------------------------------------
    // Policy
    // ------------------------------------------------------------------------------------------------

    async policy(organizationId: string) {
        const s = await this.access.settings(organizationId);
        const allowed = (s.encryption_allowed_kinds ?? DEFAULT_ENCRYPTION_KINDS).filter((k) => ENCRYPTABLE_KINDS.includes(k));
        return { enabled: !!s.encryption_enabled, allowed_kinds: allowed };
    }

    /** Key material is held by people only: members now, portal users later. Never API keys or service accounts. */
    private requireHuman(ctx: OrgContext): string {
        if (!ctx.user_id || ctx.actor_type !== 'USER') throw new ForbiddenException({ message: 'Only people can hold encryption keys (not API keys or service accounts)', code: 'encryption_person_required' });
        return ctx.user_id;
    }

    private assertUse(ctx: OrgContext) {
        if (!ctx.can('messaging.encryption.use')) throw new ForbiddenException({ message: 'You do not have permission to use encrypted messaging (messaging.encryption.use)', code: 'permission_denied', permissions: ['messaging.encryption.use'] });
    }

    /** New encrypted conversations and encrypted DM messages need the organization policy and an allowed kind. */
    async assertKindAllowed(organizationId: string, kind: ChannelKind) {
        const policy = await this.policy(organizationId);
        if (!policy.enabled) throw new ForbiddenException({ message: 'End-to-end encrypted messaging is turned off in your organization', code: 'encryption_disabled' });
        if (!policy.allowed_kinds.includes(kind)) throw new ForbiddenException({ message: 'This kind of conversation cannot be encrypted in your organization', code: 'encryption_kind_not_allowed' });
    }

    /** Guests and external participants cannot hold keys yet. */
    async assertNoExternalMembers(channelId: string) {
        const n = await this.prisma.channelMember.count({
            where: { channel_id: channelId, ...ACTIVE_MEMBER, OR: [{ external_user_id: { not: null } }, { role: { in: [ChannelMemberRole.GUEST, ChannelMemberRole.EXTERNAL] } }] },
        });
        if (n) throw new ForbiddenException({ message: 'Guests and external people cannot take part in encrypted conversations yet', code: 'ENCRYPTION_GUESTS_NOT_SUPPORTED' });
    }

    /** Turning on encryption for a whole conversation (create or settings): permission, policy, role, no guests. */
    async assertCanEnable(ctx: OrgContext, channel: Pick<Channel, 'id' | 'kind'> & { me: ChannelMember | null }, isNew = false) {
        this.requireHuman(ctx);
        this.assertUse(ctx);
        await this.assertKindAllowed(ctx.organization_id, channel.kind);
        if (!isNew) {
            if (!DM_KINDS.includes(channel.kind)) this.access.assertChannelAdmin(ctx, channel.me);
            await this.assertNoExternalMembers(channel.id);
        }
    }

    /**
     * Turning encryption off: the same people who may turn it on (channel admins; anyone in a DM), people only (not API
     * keys or agents). Not limited by the organization policy, so conversations can always be turned back to plain.
     */
    async assertCanDisable(ctx: OrgContext, channel: Pick<Channel, 'id' | 'kind'> & { me: ChannelMember | null }) {
        this.requireHuman(ctx);
        this.assertUse(ctx);
        if (!DM_KINDS.includes(channel.kind)) this.access.assertChannelAdmin(ctx, channel.me);
    }

    /**
     * An encrypted message (or edit) may be stored: the conversation is encrypted, or it is a DM where single messages may
     * be encrypted; the sender uses their own active key and the current epoch, and the epoch does not need rotating.
     */
    async assertSendable(ctx: OrgContext, channel: Channel, enc: EncryptedInput) {
        const userId = this.requireHuman(ctx);
        this.assertUse(ctx);
        if (!channel.is_encrypted) {
            if (!DM_KINDS.includes(channel.kind)) throw new BadRequestException({ message: 'Single messages can only be encrypted in direct messages', code: 'encryption_not_available' });
            await this.assertKindAllowed(ctx.organization_id, channel.kind);
        }
        const key = await this.activeKey(ctx.organization_id, userId);
        if (!key || key.id !== enc.sender_key_id) throw new BadRequestException({ message: 'Your encryption key changed. Reload and try again.', code: 'encryption_key_mismatch' });
        if (!channel.current_key_epoch || enc.epoch !== channel.current_key_epoch) throw new ConflictException({ message: 'The conversation key changed. Reload and try again.', code: 'key_epoch_outdated' });
        if (await this.rotationRequired(channel)) throw new ConflictException({ message: 'The conversation needs a new key first', code: 'KEY_ROTATION_REQUIRED' });
        await this.assertNoExternalMembers(channel.id);
    }

    /** Drafts of encrypted messages: the sender may hold a key of that epoch (no rotation check — drafts are private). */
    async assertDraftable(ctx: OrgContext, channel: Channel, epoch: number) {
        this.requireHuman(ctx);
        this.assertUse(ctx);
        if (!channel.is_encrypted && !DM_KINDS.includes(channel.kind)) throw new BadRequestException({ message: 'Single messages can only be encrypted in direct messages', code: 'encryption_not_available' });
        if (epoch < 1 || epoch > channel.current_key_epoch) throw new BadRequestException({ message: 'Unknown conversation key', code: 'key_epoch_unknown' });
    }

    // ------------------------------------------------------------------------------------------------
    // My key set
    // ------------------------------------------------------------------------------------------------

    activeKey(organizationId: string, userId: string) {
        return this.prisma.messagingUserKey.findFirst({ where: { organization_id: organizationId, user_id: userId, status: MessagingKeyStatus.ACTIVE } });
    }

    /** My key bundle (still wrapped: only my passphrase or recovery key opens it) and the organization policy. */
    async mine(ctx: OrgContext) {
        const userId = this.requireHuman(ctx);
        const [key, policy, revoked] = await Promise.all([
            this.activeKey(ctx.organization_id, userId),
            this.policy(ctx.organization_id),
            this.prisma.messagingUserKey.findFirst({ where: { organization_id: ctx.organization_id, user_id: userId, status: MessagingKeyStatus.REVOKED }, orderBy: { revoked_at: 'desc' }, select: { revoked_at: true, revoke_reason: true } }),
        ]);
        return {
            policy,
            can_use: ctx.can('messaging.encryption.use'),
            key: key && {
                id: key.id,
                public_agreement_key: key.public_agreement_key,
                public_signing_key: key.public_signing_key,
                fingerprint: key.fingerprint,
                encrypted_private_keys: key.encrypted_private_keys,
                master_key_by_passphrase: key.master_key_by_passphrase,
                passphrase_kdf: key.passphrase_kdf,
                master_key_by_recovery: key.master_key_by_recovery,
                recovery_kdf: key.recovery_kdf,
                created_at: key.created_at,
            },
            /** Last revoked key set: an admin revoked it, or I reset my keys. */
            last_revoked: revoked,
        };
    }

    /** Set up (first time) or reset (an active key set exists: it is revoked) my key set. */
    async register(ctx: OrgContext, dto: RegisterKeysInput) {
        const userId = this.requireHuman(ctx);
        this.assertUse(ctx);
        if (!isRawPublicKey(dto.public_agreement_key) || !isRawPublicKey(dto.public_signing_key)) throw new BadRequestException({ message: 'Public keys must be raw 32-byte keys', code: 'encryption_key_invalid' });
        const fingerprint = keyFingerprint(dto.public_agreement_key, dto.public_signing_key);
        const json = (v: unknown) => v as Prisma.InputJsonValue;
        const { created, reset } = await this.prisma.$transaction(async (tx) => {
            const revoked = await tx.messagingUserKey.updateMany({
                where: { organization_id: ctx.organization_id, user_id: userId, status: MessagingKeyStatus.ACTIVE },
                data: { status: MessagingKeyStatus.REVOKED, revoked_at: new Date(), revoked_by_user_id: userId, revoke_reason: 'reset' },
            });
            const row = await tx.messagingUserKey.create({
                data: {
                    organization_id: ctx.organization_id, user_id: userId, fingerprint,
                    public_agreement_key: dto.public_agreement_key, public_signing_key: dto.public_signing_key,
                    encrypted_private_keys: json(dto.encrypted_private_keys),
                    master_key_by_passphrase: json(dto.master_key_by_passphrase), passphrase_kdf: json(dto.passphrase_kdf),
                    master_key_by_recovery: json(dto.master_key_by_recovery), recovery_kdf: json(dto.recovery_kdf),
                },
            });
            // My verification marks were signed by the old key: they go with it (I compare codes again with the new one).
            if (revoked.count) await tx.messagingKeyVerification.deleteMany({ where: { organization_id: ctx.organization_id, verifier_user_id: userId } });
            return { created: row, reset: revoked.count > 0 };
        });
        await this.audit.record(ctx, reset ? 'messaging.encryption.keys_reset' : 'messaging.encryption.keys_created', { resource_type: 'messaging_user_key', resource_id: created.id, metadata: { fingerprint } });
        this.events.publish(ctx, { event_key: reset ? 'messaging.encryption.keys_reset' : 'messaging.encryption.keys_created', module: ModuleKey.MESSAGING, entity_kind: 'messaging_user_key', entity_id: created.id, payload: { user_id: userId } });
        await this.notifyUserConversations(ctx.organization_id, userId, reset ? `${await this.nameOf(userId)} reset their encryption keys. Compare safety codes again before sharing anything sensitive.` : undefined);
        return this.mine(ctx);
    }

    /** Change the passphrase or issue a new recovery key: only the wrapping of the master key changes. */
    async rewrap(ctx: OrgContext, dto: RewrapKeysInput) {
        const userId = this.requireHuman(ctx);
        const key = await this.activeKey(ctx.organization_id, userId);
        if (!key) throw new NotFoundException({ message: 'Set up encryption first', code: 'encryption_not_set_up' });
        await this.prisma.messagingUserKey.update({
            where: { id: key.id },
            data: {
                ...(dto.master_key_by_passphrase && { master_key_by_passphrase: dto.master_key_by_passphrase as Prisma.InputJsonValue, passphrase_kdf: dto.passphrase_kdf as Prisma.InputJsonValue }),
                ...(dto.master_key_by_recovery && { master_key_by_recovery: dto.master_key_by_recovery as Prisma.InputJsonValue, recovery_kdf: dto.recovery_kdf as Prisma.InputJsonValue }),
            },
        });
        if (dto.master_key_by_passphrase) await this.audit.record(ctx, 'messaging.encryption.passphrase_changed', { resource_type: 'messaging_user_key', resource_id: key.id });
        if (dto.master_key_by_recovery) await this.audit.record(ctx, 'messaging.encryption.recovery_key_regenerated', { resource_type: 'messaging_user_key', resource_id: key.id });
        return this.mine(ctx);
    }

    /** The recovery key was used to unlock on a device (the passphrase is set again right after). Audit only. */
    async recoveryUsed(ctx: OrgContext) {
        const userId = this.requireHuman(ctx);
        const key = await this.activeKey(ctx.organization_id, userId);
        if (!key) throw new NotFoundException({ message: 'Set up encryption first', code: 'encryption_not_set_up' });
        await this.audit.record(ctx, 'messaging.encryption.recovery_used', { resource_type: 'messaging_user_key', resource_id: key.id });
        return { success: true };
    }

    /** Public keys of people in this organization (active ones by user, or any by key id to check old signatures). */
    async publicKeys(ctx: OrgContext, query: PublicKeysQuery) {
        if (!query.user_ids.length && !query.key_ids.length) return { data: [] };
        const rows = await this.prisma.messagingUserKey.findMany({
            where: {
                organization_id: ctx.organization_id,
                OR: [
                    ...(query.user_ids.length ? [{ user_id: { in: query.user_ids }, status: MessagingKeyStatus.ACTIVE }] : []),
                    ...(query.key_ids.length ? [{ id: { in: query.key_ids } }] : []),
                ],
            },
            select: PUBLIC_KEY_SELECT,
        });
        return { data: rows };
    }

    // ------------------------------------------------------------------------------------------------
    // Conversation keys
    // ------------------------------------------------------------------------------------------------

    /** Active participants of a channel as people (internal members by their user, external participants as themselves). */
    private async memberUsers(channelId: string): Promise<MemberUser[]> {
        const rows = await this.prisma.channelMember.findMany({
            where: { channel_id: channelId, ...ACTIVE_MEMBER },
            select: {
                role: true, membership_id: true, external_user_id: true,
                membership: { select: { status: true, user_id: true, user: { select: USER_PUBLIC_SELECT } } },
                external_user: { select: USER_PUBLIC_SELECT },
            },
        });
        return rows
            .filter((r) => r.external_user_id || r.membership?.status === 'ACTIVE')
            .map((r) => ({
                user_id: (r.membership?.user_id ?? r.external_user_id) as string,
                membership_id: r.membership_id,
                name: personName(r.membership?.user ?? r.external_user),
                external: !!r.external_user_id || r.role === ChannelMemberRole.GUEST || r.role === ChannelMemberRole.EXTERNAL,
            }));
    }

    private async keysOf(organizationId: string, userIds: string[]) {
        if (!userIds.length) return [];
        return this.prisma.messagingUserKey.findMany({ where: { organization_id: organizationId, user_id: { in: userIds }, status: MessagingKeyStatus.ACTIVE }, select: PUBLIC_KEY_SELECT });
    }

    /** Someone who holds the current epoch left the conversation or lost their key: the next sender starts a new epoch. */
    async rotationRequired(channel: Pick<Channel, 'id' | 'current_key_epoch'>, members?: MemberUser[]) {
        if (!channel.current_key_epoch) return false;
        const envs = await this.prisma.channelKeyEnvelope.findMany({
            where: { channel_id: channel.id, epoch: { epoch: channel.current_key_epoch } },
            select: { recipient_user_id: true, recipient_key: { select: { status: true } } },
        });
        const active = new Set((members ?? (await this.memberUsers(channel.id))).filter((m) => !m.external).map((m) => m.user_id));
        return envs.some((e) => e.recipient_key.status !== MessagingKeyStatus.ACTIVE || !active.has(e.recipient_user_id));
    }

    /**
     * Envelopes still to be made, per member key set: the current epoch for everyone; earlier epochs for new members when
     * the conversation shares history, and always the epochs a member held under an earlier key (history restore).
     */
    private async needed(channel: Pick<Channel, 'id' | 'current_key_epoch' | 'share_history_with_new_members'>, keys: Awaited<ReturnType<MessagingEncryptionService['keysOf']>>) {
        if (!channel.current_key_epoch || !keys.length) return [];
        const epochs = await this.prisma.channelKeyEpoch.findMany({
            where: { channel_id: channel.id },
            orderBy: { epoch: 'asc' },
            select: { epoch: true, envelopes: { select: { recipient_key_id: true, recipient_user_id: true } } },
        });
        return keys
            .map((k) => {
                const missing = epochs
                    .filter((e) => e.epoch === channel.current_key_epoch || channel.share_history_with_new_members || e.envelopes.some((x) => x.recipient_user_id === k.user_id))
                    .filter((e) => !e.envelopes.some((x) => x.recipient_key_id === k.id))
                    .map((e) => e.epoch);
                return { recipient_key_id: k.id, recipient_user_id: k.user_id, public_agreement_key: k.public_agreement_key, epochs: missing };
            })
            .filter((n) => n.epochs.length);
    }

    /**
     * Everything a browser needs for one conversation: my envelopes (to open the epoch keys), members' public keys and
     * safety codes, whether a new epoch is due, and the envelopes still to be made for others.
     */
    async channelState(ctx: OrgContext, channelId: string) {
        const channel = await this.access.channelForRead(ctx, channelId);
        const [members, policy] = await Promise.all([this.memberUsers(channelId), this.policy(ctx.organization_id)]);
        const internal = members.filter((m) => !m.external);
        const keys = await this.keysOf(ctx.organization_id, internal.map((m) => m.user_id));
        const keyBy = new Map(keys.map((k) => [k.user_id, k]));
        const [mine, current, rotation_required, pending] = await Promise.all([
            ctx.user_id
                ? this.prisma.channelKeyEnvelope.findMany({
                    where: { channel_id: channelId, recipient_user_id: ctx.user_id },
                    select: {
                        recipient_key_id: true, wrapped_key: true, ephemeral_public_key: true, wrapped_by_key_id: true, wrapped_by_user_id: true, signature: true,
                        epoch: { select: { epoch: true } }, wrapper_key: { select: { public_signing_key: true } },
                    },
                })
                : [],
            channel.current_key_epoch
                ? this.prisma.channelKeyEnvelope.findMany({ where: { channel_id: channelId, epoch: { epoch: channel.current_key_epoch } }, select: { recipient_key_id: true } })
                : [],
            this.rotationRequired(channel, members),
            this.needed(channel, keys),
        ]);
        const holding = new Set(current.map((e) => e.recipient_key_id));
        return {
            channel_id: channelId,
            kind: channel.kind,
            is_encrypted: channel.is_encrypted,
            current_key_epoch: channel.current_key_epoch,
            share_history_with_new_members: channel.share_history_with_new_members,
            /** Encryption can be used here at all (organization policy and conversation kind). Existing encrypted conversations stay readable regardless. */
            available: policy.enabled && policy.allowed_kinds.includes(channel.kind),
            can_use: ctx.can('messaging.encryption.use'),
            has_external_members: members.some((m) => m.external),
            rotation_required,
            members: members.map((m) => {
                const k = keyBy.get(m.user_id);
                return {
                    user_id: m.user_id, membership_id: m.membership_id, name: m.name, external: m.external,
                    key: !m.external && k ? { key_id: k.id, fingerprint: k.fingerprint, public_agreement_key: k.public_agreement_key, public_signing_key: k.public_signing_key } : null,
                    has_current_key: !!k && holding.has(k.id),
                };
            }),
            my_envelopes: mine.map((e) => ({
                epoch: e.epoch.epoch, recipient_key_id: e.recipient_key_id, wrapped_key: e.wrapped_key, ephemeral_public_key: e.ephemeral_public_key,
                wrapped_by_key_id: e.wrapped_by_key_id, wrapped_by_user_id: e.wrapped_by_user_id, wrapper_signing_key: e.wrapper_key.public_signing_key, signature: e.signature,
            })),
            pending,
        };
    }

    /**
     * Start the next epoch: epoch 1 when encryption begins, later ones when rotation is due. The browser sends one envelope
     * per active member key set — exactly those, or it is refused so the key never reaches someone it should not.
     */
    async createEpoch(ctx: OrgContext, channelId: string, dto: CreateEpochInput) {
        const userId = this.requireHuman(ctx);
        this.assertUse(ctx);
        const channel = await this.access.channelForMember(ctx, channelId);
        this.access.assertNotArchived(channel);
        if (!channel.is_encrypted) {
            if (!DM_KINDS.includes(channel.kind)) throw new BadRequestException({ message: 'Turn on encryption for this channel first', code: 'encryption_not_enabled' });
            await this.assertKindAllowed(ctx.organization_id, channel.kind);
        }
        const members = await this.memberUsers(channelId);
        if (members.some((m) => m.external)) throw new ForbiddenException({ message: 'Guests and external people cannot take part in encrypted conversations yet', code: 'ENCRYPTION_GUESTS_NOT_SUPPORTED' });
        const myKey = await this.activeKey(ctx.organization_id, userId);
        if (!myKey) throw new BadRequestException({ message: 'Set up encryption first', code: 'encryption_not_set_up' });

        const current = channel.current_key_epoch;
        if (dto.epoch !== current + 1) throw new ConflictException({ message: 'Someone else changed the conversation key. Reload and try again.', code: 'key_epoch_conflict' });
        const revokedHolder = current
            ? await this.prisma.channelKeyEnvelope.count({ where: { channel_id: channelId, epoch: { epoch: current }, recipient_key: { status: MessagingKeyStatus.REVOKED } } })
            : 0;
        if (current && !(await this.rotationRequired(channel, members))) throw new ConflictException({ message: 'The conversation key is still current', code: 'key_rotation_not_needed' });

        const keys = await this.keysOf(ctx.organization_id, members.map((m) => m.user_id));
        const expected = new Map(keys.map((k) => [k.id, k]));
        const got = new Set(dto.envelopes.map((e) => e.recipient_key_id));
        if (got.size !== dto.envelopes.length || got.size !== expected.size || [...got].some((id) => !expected.has(id))) {
            throw new BadRequestException({ message: 'The key must be shared with exactly the current members. Reload and try again.', code: 'key_envelopes_mismatch' });
        }
        const reason = !current ? ChannelKeyEpochReason.CREATED : revokedHolder ? ChannelKeyEpochReason.KEY_REVOKED : ChannelKeyEpochReason.MEMBER_REMOVED;
        try {
            await this.prisma.$transaction(async (tx) => {
                const moved = await tx.channel.updateMany({ where: { id: channelId, current_key_epoch: current }, data: { current_key_epoch: dto.epoch } });
                if (!moved.count) throw new ConflictException({ message: 'Someone else changed the conversation key. Reload and try again.', code: 'key_epoch_conflict' });
                const epoch = await tx.channelKeyEpoch.create({ data: { organization_id: ctx.organization_id, channel_id: channelId, epoch: dto.epoch, reason, created_by_user_id: userId } });
                await tx.channelKeyEnvelope.createMany({
                    data: dto.envelopes.map((e) => ({
                        organization_id: ctx.organization_id, channel_id: channelId, epoch_id: epoch.id,
                        recipient_user_id: expected.get(e.recipient_key_id)!.user_id, recipient_key_id: e.recipient_key_id,
                        wrapped_key: e.wrapped_key, ephemeral_public_key: e.ephemeral_public_key, signature: e.signature,
                        wrapped_by_user_id: userId, wrapped_by_key_id: myKey.id,
                    })),
                });
            });
        } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException({ message: 'Someone else changed the conversation key. Reload and try again.', code: 'key_epoch_conflict' });
            throw error;
        }
        await this.audit.record(ctx, 'messaging.channel.key_rotated', { resource_type: 'channel', resource_id: channelId, metadata: { epoch: dto.epoch, reason, recipients: dto.envelopes.length } });
        this.realtime.toChannel(channelId, 'encryption.updated', { channel_id: channelId });
        return this.channelState(ctx, channelId);
    }

    /** Share epoch keys with members who still need them (new members, history restore after a key reset). */
    async addEnvelopes(ctx: OrgContext, channelId: string, dto: AddEnvelopesInput) {
        const userId = this.requireHuman(ctx);
        this.assertUse(ctx);
        const channel = await this.access.channelForMember(ctx, channelId);
        const myKey = await this.activeKey(ctx.organization_id, userId);
        if (!myKey) throw new BadRequestException({ message: 'Set up encryption first', code: 'encryption_not_set_up' });
        const members = (await this.memberUsers(channelId)).filter((m) => !m.external);
        const keys = await this.keysOf(ctx.organization_id, members.map((m) => m.user_id));
        const needed = new Map((await this.needed(channel, keys)).map((n) => [n.recipient_key_id, n]));
        const epochs = await this.prisma.channelKeyEpoch.findMany({
            where: { channel_id: channelId },
            select: { id: true, epoch: true, envelopes: { where: { recipient_key_id: myKey.id }, select: { id: true } } },
        });
        // A wrapper can only share an epoch it holds itself.
        const held = new Map(epochs.filter((e) => e.envelopes.length).map((e) => [e.epoch, e.id]));
        const accepted = dto.envelopes.filter((e) => needed.get(e.recipient_key_id)?.epochs.includes(e.epoch) && held.has(e.epoch));
        if (accepted.length) {
            await this.prisma.channelKeyEnvelope.createMany({
                data: accepted.map((e) => ({
                    organization_id: ctx.organization_id, channel_id: channelId, epoch_id: held.get(e.epoch)!,
                    recipient_user_id: needed.get(e.recipient_key_id)!.recipient_user_id, recipient_key_id: e.recipient_key_id,
                    wrapped_key: e.wrapped_key, ephemeral_public_key: e.ephemeral_public_key, signature: e.signature,
                    wrapped_by_user_id: userId, wrapped_by_key_id: myKey.id,
                })),
                skipDuplicates: true,
            });
            await this.audit.record(ctx, 'messaging.channel.keys_shared', {
                resource_type: 'channel', resource_id: channelId,
                metadata: { recipients: new Set(accepted.map((e) => e.recipient_key_id)).size, envelopes: accepted.length },
            });
            this.realtime.toChannel(channelId, 'encryption.updated', { channel_id: channelId });
        }
        return { added: accepted.length, ignored: dto.envelopes.length - accepted.length };
    }

    // ------------------------------------------------------------------------------------------------
    // Administration
    // ------------------------------------------------------------------------------------------------

    /** Who has set up encryption (no key material). */
    async status(ctx: OrgContext) {
        const [memberships, keys, policy] = await Promise.all([
            this.prisma.membership.findMany({ where: { organization_id: ctx.organization_id, status: 'ACTIVE' }, select: { id: true, user_id: true, job_title: true, user: { select: USER_PUBLIC_SELECT } } }),
            this.prisma.messagingUserKey.findMany({ where: { organization_id: ctx.organization_id }, select: { id: true, user_id: true, status: true, fingerprint: true, created_at: true, revoked_at: true, revoke_reason: true }, orderBy: { created_at: 'desc' } }),
            this.policy(ctx.organization_id),
        ]);
        const data = memberships
            .map((m) => {
                const mine = keys.filter((k) => k.user_id === m.user_id);
                const active = mine.find((k) => k.status === MessagingKeyStatus.ACTIVE);
                return {
                    membership_id: m.id, user_id: m.user_id, name: personName(m.user), email: m.user.email ?? null, job_title: m.job_title,
                    key: active ? { key_id: active.id, fingerprint: active.fingerprint, created_at: active.created_at } : null,
                    revoked_count: mine.filter((k) => k.status === MessagingKeyStatus.REVOKED).length,
                };
            })
            .sort((a, b) => a.name.localeCompare(b.name));
        return { policy, summary: { members: data.length, set_up: data.filter((d) => d.key).length }, data };
    }

    /** Revoke a member's key set (lost device, offboarding). Every conversation they hold a key of rotates on its next message. */
    async revoke(ctx: OrgContext, userId: string) {
        const key = await this.activeKey(ctx.organization_id, userId);
        if (!key) throw new NotFoundException({ message: 'This person has no active encryption key', code: 'encryption_key_not_found' });
        await this.prisma.messagingUserKey.update({ where: { id: key.id }, data: { status: MessagingKeyStatus.REVOKED, revoked_at: new Date(), revoked_by_user_id: ctx.user_id, revoke_reason: 'admin_revoked' } });
        await this.audit.record(ctx, 'messaging.encryption.key_revoked', { resource_type: 'messaging_user_key', resource_id: key.id, metadata: { user_id: userId, fingerprint: key.fingerprint, sensitive: true } });
        this.events.publish(ctx, { event_key: 'messaging.encryption.key_revoked', module: ModuleKey.MESSAGING, entity_kind: 'messaging_user_key', entity_id: key.id, payload: { user_id: userId } });
        await this.notifyUserConversations(ctx.organization_id, userId, `An administrator revoked ${await this.nameOf(userId)}'s encryption keys. Their new keys need a new safety-code check.`, ctx);
        return { success: true };
    }

    /**
     * A key changed: every encrypted conversation of this person refreshes its key state, and — for a reset or a
     * revoke — gets a timeline line so everyone knows to compare safety codes again.
     */
    private async notifyUserConversations(organizationId: string, userId: string, notice?: string, actor?: OrgContext) {
        const rows = await this.prisma.channelMember.findMany({
            where: { ...ACTIVE_MEMBER, channel: { organization_id: organizationId, OR: [{ is_encrypted: true }, { current_key_epoch: { gt: 0 } }] }, OR: [{ membership: { user_id: userId } }, { external_user_id: userId }] },
            select: { channel_id: true, membership_id: true },
        });
        if (notice && rows.length) {
            // Loaded lazily: MessagesService depends on this service.
            const { MessagesService } = await import('./messages.service');
            const messages = this.moduleRef.get(MessagesService, { strict: false });
            for (const r of rows) {
                // The line is posted as the person whose key changed (an admin is not necessarily in the conversation).
                const as = { ...(actor ?? ({} as OrgContext)), organization_id: organizationId, membership_id: r.membership_id ?? actor?.membership_id } as OrgContext;
                await messages.postSystem(as, r.channel_id, 'encryption_key_changed', notice);
            }
        }
        for (const r of rows) this.realtime.toChannel(r.channel_id, 'encryption.updated', { channel_id: r.channel_id, user_id: userId, key_changed: true });
    }

    private async nameOf(userId: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId }, select: USER_PUBLIC_SELECT });
        return user ? personName(user) : 'Someone';
    }

    // ------------------------------------------------------------------------------------------------
    // Safety-code verification (private to the verifier)
    // ------------------------------------------------------------------------------------------------

    /** My verification marks. The browser checks each signature with my own key and compares the fingerprint itself. */
    async verifications(ctx: OrgContext) {
        const userId = this.requireHuman(ctx);
        const rows = await this.prisma.messagingKeyVerification.findMany({
            where: { organization_id: ctx.organization_id, verifier_user_id: userId },
            select: { subject_user_id: true, subject_key_id: true, fingerprint: true, verifier_key_id: true, signature: true, created_at: true, updated_at: true },
        });
        return { data: rows };
    }

    /** Mark a person's current key as compared. Signed by my active key over exactly that key and fingerprint. */
    async verify(ctx: OrgContext, subjectUserId: string, dto: VerifyKeyInput) {
        const userId = this.requireHuman(ctx);
        this.assertUse(ctx);
        if (subjectUserId === userId) throw new BadRequestException({ message: 'You cannot verify your own key', code: 'encryption_verify_self' });
        const [mine, theirs] = await Promise.all([this.activeKey(ctx.organization_id, userId), this.activeKey(ctx.organization_id, subjectUserId)]);
        if (!mine || mine.id !== dto.verifier_key_id) throw new ConflictException({ message: 'Your encryption key changed. Unlock again and retry.', code: 'encryption_key_stale' });
        if (!theirs || theirs.id !== dto.key_id || theirs.fingerprint !== dto.fingerprint) throw new ConflictException({ message: "This person's key changed. Compare the new safety code.", code: 'encryption_subject_key_changed' });
        if (!verifyEd25519(mine.public_signing_key, verificationSigningInput(ctx.organization_id, subjectUserId, dto.key_id, dto.fingerprint), dto.signature)) {
            throw new BadRequestException({ message: 'Invalid signature', code: 'encryption_signature_invalid' });
        }
        const data = { verifier_key_id: mine.id, subject_key_id: theirs.id, fingerprint: theirs.fingerprint, signature: dto.signature };
        await this.prisma.messagingKeyVerification.upsert({
            where: { organization_id_verifier_user_id_subject_user_id: { organization_id: ctx.organization_id, verifier_user_id: userId, subject_user_id: subjectUserId } },
            create: { organization_id: ctx.organization_id, verifier_user_id: userId, subject_user_id: subjectUserId, ...data },
            update: data,
        });
        await this.audit.record(ctx, 'messaging.encryption.key_verified', { resource_type: 'messaging_user_key', resource_id: theirs.id, metadata: { user_id: subjectUserId, fingerprint: theirs.fingerprint } });
        return this.verifications(ctx);
    }

    /** Remove my mark for a person. */
    async unverify(ctx: OrgContext, subjectUserId: string) {
        const userId = this.requireHuman(ctx);
        const { count } = await this.prisma.messagingKeyVerification.deleteMany({ where: { organization_id: ctx.organization_id, verifier_user_id: userId, subject_user_id: subjectUserId } });
        if (count) await this.audit.record(ctx, 'messaging.encryption.key_verification_removed', { resource_type: 'user', resource_id: subjectUserId });
        return this.verifications(ctx);
    }
}
