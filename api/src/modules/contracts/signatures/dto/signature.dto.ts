import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, Equals, IsArray, IsBoolean, IsEmail, IsEnum, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { SignatureRequestStatus, SigningOrder } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, csv } from '@/shared/utils/pagination/pagination.utils';

export class SignerInputDto {
    @ApiProperty({ required: false, description: 'ID of the contract signatory this signer represents. Must belong to a party of this contract.' }) @IsOptional() @IsUUID() signatory_id?: string;
    @ApiProperty({ description: 'Full name of the signer.', example: 'Lena Kovac' }) @IsString() @MinLength(1) @MaxLength(160) name: string;
    @ApiProperty({ description: 'Email address the invitation and identity codes go to. Each signer needs a different address.', example: 'lena@acme.example' }) @IsEmail() email: string;
    @ApiProperty({ required: false, description: 'Job title shown on the signature page.' }) @IsOptional() @IsString() @MaxLength(120) title?: string;
    @ApiProperty({ required: false, description: 'Phone number in E.164 format. Enables SMS identity codes when the organization has an SMS connection.', example: '+306912345678' }) @IsOptional() @IsString() @MaxLength(20) phone?: string;
    @ApiProperty({ required: false, description: 'Signing position for `SEQUENTIAL` requests (1–20); signers with the same value sign in parallel. Defaults to the position in the list. Ignored for `PARALLEL`.' }) @IsOptional() @IsInt() @Min(1) @Max(20) order?: number;
}

export class CreateSignatureRequestDto {
    @ApiProperty({ enum: SigningOrder, required: false, description: '`SEQUENTIAL` (default): signers are invited in `order`. `PARALLEL`: everyone is invited at once.' }) @IsOptional() @IsEnum(SigningOrder) signing_order?: SigningOrder;
    @ApiProperty({ type: [SignerInputDto], required: false, description: 'Who signs. Defaults to the required signatories of the contract parties, one signing position per party in party order.' })
    @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => SignerInputDto) signers?: SignerInputDto[];
    @ApiProperty({ required: false, description: 'Personal message added to the invitation email and shown on the signing page.' }) @IsOptional() @IsString() @MaxLength(4000) message?: string;
    @ApiProperty({ required: false, example: 30, description: 'Days until the request expires (1–180, default 30). An expired request unlocks the version.' }) @IsOptional() @IsInt() @Min(1) @Max(180) expires_in_days?: number;
    @ApiProperty({ required: false, description: 'Automatic reminders to the signers whose turn it is, as `{ frequency_days, max_reminders }`. Default `{ frequency_days: 3, max_reminders: 3 }`; a final reminder is also sent when the request expires within 48 hours.', example: { frequency_days: 3, max_reminders: 3 } }) @IsOptional() @IsObject() reminder_settings?: Record<string, unknown>;
}

export class ResendSignatureRequestDto {
    @ApiProperty({ required: false, type: [String], description: 'Signers to resend to (default: every signer whose turn it is). Only unfinished signers whose turn it is can receive it.' })
    @IsOptional() @IsArray() @ArrayMaxSize(20) @IsUUID('all', { each: true }) signer_ids?: string[];
    @ApiProperty({ required: false, description: 'Message added to the email.' }) @IsOptional() @IsString() @MaxLength(4000) message?: string;
}
export const ResendSignatureSchema = z.object({
    id: z.string().uuid(),
    signer_ids: z.array(z.string().uuid()).max(20).optional(),
    message: z.string().max(4000).optional(),
});

export class CancelSignatureRequestDto {
    @ApiProperty({ required: false, description: 'Why the request is cancelled (stored on the request and in the evidence trail).' }) @IsOptional() @IsString() @MaxLength(1000) reason?: string;
}
export const CancelSignatureSchema = z.object({
    id: z.string().uuid(),
    reason: z.string().max(1000).optional().describe('Why the request is cancelled (stored on the request and in the evidence trail).'),
});

// --- Public signing ---------------------------------------------------------------------

export class SendCodeDto {
    @ApiProperty({ enum: ['EMAIL', 'SMS'], required: false, description: 'Preferred channel. Default: SMS when the signer has a phone number and the organization has an SMS connection, otherwise email. `SMS` falls back to email when it is not available.' }) @IsOptional() @IsIn(['EMAIL', 'SMS']) channel?: 'EMAIL' | 'SMS';
}

export class VerifyCodeDto {
    @ApiProperty({ example: '482913', description: 'The 6-digit code that was sent.' }) @Matches(/^\d{6}$/, { message: 'Enter the 6-digit code' }) code: string;
}

export class SignDto {
    @ApiProperty({ enum: ['TYPED', 'DRAWN'], description: '`TYPED`: sign by typing your name (`typed_name`). `DRAWN`: sign with a drawn image (`signature_data_url`).' }) @IsIn(['TYPED', 'DRAWN']) signature_type: 'TYPED' | 'DRAWN';
    @ApiProperty({ required: false, description: 'Your full name. Required for `TYPED`.', example: 'Lena Kovac' }) @IsOptional() @IsString() @MinLength(2) @MaxLength(160) typed_name?: string;
    @ApiProperty({ required: false, description: 'PNG data URL of the drawn signature (`data:image/png;base64,...`). Required for `DRAWN`.' }) @IsOptional() @IsString() @MaxLength(400_000) signature_data_url?: string;
    @ApiProperty({ description: 'Must be `true`: you accept the electronic signature terms.' }) @IsBoolean() @Equals(true, { message: 'You must accept the electronic signature terms' }) consent_accepted: boolean;
    @ApiProperty({ description: 'ID of the consent text you accepted, from `consent_text.id` in the signing state.' }) @IsUUID() consent_text_id: string;
}

export class DeclineDto {
    @ApiProperty({ description: 'Why you decline. Shared with the sender.' }) @IsString() @MinLength(2) @MaxLength(2000) reason: string;
}

export const SignatureRequestQuerySchema = BaseListQuerySchema.extend({
    status: csv(z.nativeEnum(SignatureRequestStatus)).meta({ description: 'Only requests in these statuses, comma-separated.', example: 'SENT,VIEWED,PARTIALLY_SIGNED' }),
    contract_id: z.string().uuid().optional().describe('Only requests of this contract.'),
});
export type SignatureRequestQuery = z.infer<typeof SignatureRequestQuerySchema>;

export const SendSignatureSchema = z.object({
    contract_id: z.string().uuid(),
    version_id: z.string().uuid(),
    signing_order: z.nativeEnum(SigningOrder).optional(),
    message: z.string().max(4000).optional(),
    expires_in_days: z.number().int().min(1).max(180).optional(),
});
