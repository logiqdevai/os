import { ApiProperty } from '@nestjs/swagger';
import { IsBase64, IsIn, IsInt, IsUUID, MaxLength, Min } from 'class-validator';
import { z } from 'zod';
import { E2EE_ALGORITHM } from '../utils/e2ee.utils';

/** 12 §56 — request shapes of end-to-end encryption. Key material is created and opened in the browser only. */

const b64 = (max: number) => z.string().max(max).regex(/^[A-Za-z0-9+/]+={0,2}$/, 'base64 expected');
/** AES-256-GCM output: base64 IV and ciphertext. */
const Sealed = z.object({ iv: b64(32), ciphertext: b64(20_000) });

const PassphraseKdf = z.object({ algorithm: z.literal('PBKDF2-SHA256'), iterations: z.number().int().min(100_000).max(10_000_000), salt: b64(64) });
const RecoveryKdf = z.object({ algorithm: z.literal('HKDF-SHA256'), salt: b64(64) });

export const RegisterKeysSchema = z.object({
    public_agreement_key: b64(64).describe('Your X25519 public key for key agreement: raw 32 bytes, base64.'),
    public_signing_key: b64(64).describe('Your Ed25519 public signing key: raw 32 bytes, base64.'),
    encrypted_private_keys: Sealed.describe('Your private keys sealed with AES-256-GCM under your master key (`iv` and `ciphertext`, base64).'),
    master_key_by_passphrase: Sealed.describe('Your master key sealed with AES-256-GCM under a key derived from your passphrase.'),
    passphrase_kdf: PassphraseKdf.describe('How the passphrase key is derived: `PBKDF2-SHA256` with `iterations` (100,000–10,000,000) and a base64 `salt`.'),
    master_key_by_recovery: Sealed.describe('Your master key sealed with AES-256-GCM under a key derived from your recovery key.'),
    recovery_kdf: RecoveryKdf.describe('How the recovery-key key is derived: `HKDF-SHA256` with a base64 `salt`.'),
});
export type RegisterKeysInput = z.infer<typeof RegisterKeysSchema>;

/** Change the passphrase and / or issue a new recovery key: the master key is wrapped again, nothing else changes. */
export const RewrapKeysSchema = z
    .object({
        master_key_by_passphrase: Sealed.describe('Master key sealed under your new passphrase. Send together with `passphrase_kdf`.'),
        passphrase_kdf: PassphraseKdf.describe('Derivation parameters of the new passphrase key (`PBKDF2-SHA256`, `iterations`, `salt`).'),
        master_key_by_recovery: Sealed.describe('Master key sealed under your new recovery key. Send together with `recovery_kdf`.'),
        recovery_kdf: RecoveryKdf.describe('Derivation parameters of the new recovery-key key (`HKDF-SHA256`, `salt`).'),
    })
    .partial()
    .refine((v) => !!v.master_key_by_passphrase === !!v.passphrase_kdf && !!v.master_key_by_recovery === !!v.recovery_kdf, 'Send each wrapped master key with its KDF')
    .refine((v) => !!v.master_key_by_passphrase || !!v.master_key_by_recovery, 'Nothing to change');
export type RewrapKeysInput = z.infer<typeof RewrapKeysSchema>;

const uuidList = z
    .string()
    .optional()
    .transform((v) => (v ? v.split(',').map((x) => x.trim()).filter(Boolean) : []))
    .pipe(z.array(z.string().uuid()).max(500));
export const PublicKeysQuerySchema = z.object({
    user_ids: uuidList.describe('Comma-separated user IDs (up to 500). Returns the active key of each person.'),
    key_ids: uuidList.describe('Comma-separated key IDs (up to 500). Returns those keys, including revoked ones.'),
});
export type PublicKeysQuery = z.infer<typeof PublicKeysQuerySchema>;

/** An epoch key sealed for one member key set: base64(iv ‖ ciphertext), the sender's ephemeral X25519 key, the wrapper's Ed25519 signature. */
const Envelope = z.object({
    recipient_key_id: z.string().uuid().describe('ID of the recipient\'s active key set.'),
    wrapped_key: b64(200).describe('The conversation key sealed for the recipient: base64 of IV followed by ciphertext.'),
    ephemeral_public_key: b64(64).describe('Your ephemeral X25519 public key used for this envelope (base64).'),
    signature: b64(200).describe('Your Ed25519 signature over the envelope (base64).'),
});

export const CreateEpochSchema = z.object({
    epoch: z.number().int().min(1).describe('Number of the new epoch: the current `current_key_epoch` + 1 (1 for the first key).'),
    envelopes: z.array(Envelope).min(1).max(1000).describe('Exactly one envelope per active key set of the current members, including your own.'),
});
export type CreateEpochInput = z.infer<typeof CreateEpochSchema>;

export const AddEnvelopesSchema = z.object({ envelopes: z.array(Envelope.extend({ epoch: z.number().int().min(1).describe('Epoch whose key this envelope carries. You must hold that epoch yourself.') })).min(1).max(5000).describe('Envelopes for members listed as `pending` in the conversation\'s encryption state (up to 5,000).') });
export type AddEnvelopesInput = z.infer<typeof AddEnvelopesSchema>;

export const EnableEncryptionSchema = z.object({ share_history_with_new_members: z.boolean().optional().describe('Whether people added later receive the earlier conversation keys and can read the encrypted history. Omit to keep the conversation\'s current setting.') });
export type EnableEncryptionInput = z.infer<typeof EnableEncryptionSchema>;

export const MAX_CIPHERTEXT_B64 = 300_000;

/** Encrypted content of a message or draft (REST body field `encrypted`). */
export class EncryptedPayloadDto {
    @ApiProperty({ description: 'AES-256-GCM ciphertext (base64) of the message content: text, attachment names and keys, shared records and the sender\'s signature.' })
    @IsBase64()
    @MaxLength(MAX_CIPHERTEXT_B64)
    ciphertext: string;

    @ApiProperty({ description: 'The 12-byte AES-GCM IV, base64.' })
    @IsBase64()
    @MaxLength(32)
    iv: string;

    @ApiProperty({ description: 'Conversation key epoch the content was encrypted with. Must be the conversation\'s current epoch.' })
    @IsInt()
    @Min(1)
    epoch: number;

    @ApiProperty({ enum: [E2EE_ALGORITHM], description: 'Encryption scheme. Only `AES-256-GCM/v1` is accepted.' })
    @IsIn([E2EE_ALGORITHM])
    algorithm: string;

    @ApiProperty({ description: 'ID of your active key set (UUID). A stale key answers `400` `encryption_key_mismatch`.' })
    @IsUUID()
    sender_key_id: string;
}

/** Encrypted draft: same as a message, without signature data. */
export class EncryptedDraftDto {
    @ApiProperty({ description: 'AES-256-GCM ciphertext of the draft content (base64).' })
    @IsBase64()
    @MaxLength(MAX_CIPHERTEXT_B64)
    ciphertext: string;

    @ApiProperty({ description: 'The 12-byte AES-GCM IV, base64.' })
    @IsBase64()
    @MaxLength(32)
    iv: string;

    @ApiProperty({ description: 'Conversation key epoch the draft was encrypted with; must be an epoch that exists in the conversation.' })
    @IsInt()
    @Min(1)
    epoch: number;
}

/** Disclosure of an encrypted message in a report (the reporter's browser decrypted it). */
export const DisclosureSchema = z.object({ disclosed_plaintext: z.string().max(40_000), disclosed_signature: b64(200) });

/** "I compared safety codes with this person": signed by my key over their key and fingerprint (12 §56). */
export const VerifyKeySchema = z.object({
    key_id: z.string().uuid().describe('ID of the person\'s active key set that you verified.'),
    fingerprint: z.string().regex(/^[0-9a-f]{64}$/, 'hex SHA-256 expected').describe('Fingerprint of that key (64 lowercase hex characters), the safety code you compared.'),
    verifier_key_id: z.string().uuid().describe('ID of your own active key set, which made the signature.'),
    signature: b64(200).describe('Your Ed25519 signature (base64) over `lq-e2ee-verify|v1|<organization_id>|<user_id>|<key_id>|<fingerprint>`.'),
});
export type VerifyKeyInput = z.infer<typeof VerifyKeySchema>;
