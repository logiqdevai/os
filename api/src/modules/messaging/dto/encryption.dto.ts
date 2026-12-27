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
    public_agreement_key: b64(64),
    public_signing_key: b64(64),
    encrypted_private_keys: Sealed,
    master_key_by_passphrase: Sealed,
    passphrase_kdf: PassphraseKdf,
    master_key_by_recovery: Sealed,
    recovery_kdf: RecoveryKdf,
});
export type RegisterKeysInput = z.infer<typeof RegisterKeysSchema>;

/** Change the passphrase and / or issue a new recovery key: the master key is wrapped again, nothing else changes. */
export const RewrapKeysSchema = z
    .object({ master_key_by_passphrase: Sealed, passphrase_kdf: PassphraseKdf, master_key_by_recovery: Sealed, recovery_kdf: RecoveryKdf })
    .partial()
    .refine((v) => !!v.master_key_by_passphrase === !!v.passphrase_kdf && !!v.master_key_by_recovery === !!v.recovery_kdf, 'Send each wrapped master key with its KDF')
    .refine((v) => !!v.master_key_by_passphrase || !!v.master_key_by_recovery, 'Nothing to change');
export type RewrapKeysInput = z.infer<typeof RewrapKeysSchema>;

const uuidList = z
    .string()
    .optional()
    .transform((v) => (v ? v.split(',').map((x) => x.trim()).filter(Boolean) : []))
    .pipe(z.array(z.string().uuid()).max(500));
export const PublicKeysQuerySchema = z.object({ user_ids: uuidList, key_ids: uuidList });
export type PublicKeysQuery = z.infer<typeof PublicKeysQuerySchema>;

/** An epoch key sealed for one member key set: base64(iv ‖ ciphertext), the sender's ephemeral X25519 key, the wrapper's Ed25519 signature. */
const Envelope = z.object({ recipient_key_id: z.string().uuid(), wrapped_key: b64(200), ephemeral_public_key: b64(64), signature: b64(200) });

export const CreateEpochSchema = z.object({ epoch: z.number().int().min(1), envelopes: z.array(Envelope).min(1).max(1000) });
export type CreateEpochInput = z.infer<typeof CreateEpochSchema>;

export const AddEnvelopesSchema = z.object({ envelopes: z.array(Envelope.extend({ epoch: z.number().int().min(1) })).min(1).max(5000) });
export type AddEnvelopesInput = z.infer<typeof AddEnvelopesSchema>;

export const EnableEncryptionSchema = z.object({ share_history_with_new_members: z.boolean().optional() });
export type EnableEncryptionInput = z.infer<typeof EnableEncryptionSchema>;

export const MAX_CIPHERTEXT_B64 = 300_000;

/** Encrypted content of a message or draft (REST body field `encrypted`). */
export class EncryptedPayloadDto {
    @ApiProperty({ description: 'base64 AES-256-GCM ciphertext of { body, attachments[], signature }.' })
    @IsBase64()
    @MaxLength(MAX_CIPHERTEXT_B64)
    ciphertext: string;

    @ApiProperty({ description: 'base64 12-byte IV.' })
    @IsBase64()
    @MaxLength(32)
    iv: string;

    @ApiProperty({ description: 'Conversation key epoch the content was encrypted with (the current one).' })
    @IsInt()
    @Min(1)
    epoch: number;

    @ApiProperty({ enum: [E2EE_ALGORITHM] })
    @IsIn([E2EE_ALGORITHM])
    algorithm: string;

    @ApiProperty({ description: "The sender's active MessagingUserKey id." })
    @IsUUID()
    sender_key_id: string;
}

/** Encrypted draft: same as a message, without signature data. */
export class EncryptedDraftDto {
    @ApiProperty()
    @IsBase64()
    @MaxLength(MAX_CIPHERTEXT_B64)
    ciphertext: string;

    @ApiProperty()
    @IsBase64()
    @MaxLength(32)
    iv: string;

    @ApiProperty()
    @IsInt()
    @Min(1)
    epoch: number;
}

/** Disclosure of an encrypted message in a report (the reporter's browser decrypted it). */
export const DisclosureSchema = z.object({ disclosed_plaintext: z.string().max(40_000), disclosed_signature: b64(200) });

/** "I compared safety codes with this person": signed by my key over their key and fingerprint (12 §56). */
export const VerifyKeySchema = z.object({
    key_id: z.string().uuid(),
    fingerprint: z.string().regex(/^[0-9a-f]{64}$/, 'hex SHA-256 expected'),
    verifier_key_id: z.string().uuid(),
    signature: b64(200),
});
export type VerifyKeyInput = z.infer<typeof VerifyKeySchema>;
