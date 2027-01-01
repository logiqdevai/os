import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { CommChannel } from 'generated/prisma';
import { z } from 'zod';

export class CreateSenderDomainDto {
    @ApiProperty({ example: 'mail.agency.com', description: 'Domain or subdomain to send email from. Lower-cased before saving.' })
    @IsString()
    @Matches(/^(?=.{3,253}$)([a-z0-9-]+\.)+[a-z]{2,}$/i, { message: 'Enter a domain like mail.agency.com' })
    domain: string;

    @ApiProperty({ required: false, example: 'links.agency.com', description: 'Custom domain for tracked links and the open pixel. Publish the `TRACKING` CNAME record from `dns_records` (it points at the API host), then verify the domain: once the CNAME is found, tracked emails sent from this domain use it instead of the API domain (`tracking_domain_verified_at`). Lower-cased before saving.' })
    @IsOptional()
    @IsString()
    @MaxLength(253)
    @Matches(/^(?=.{3,253}$)([a-z0-9-]+\.)+[a-z]{2,}$/i, { message: 'Enter a tracking domain like links.agency.com' })
    tracking_domain?: string;
}

export class UpdateSenderDomainDto {
    @ApiProperty({ nullable: true, example: 'links.agency.com', description: 'Custom domain for tracked links and the open pixel; `null` removes it (tracked links go back to the API domain). A new value starts unverified: publish its `TRACKING` CNAME record from `dns_records`, then verify the domain. Lower-cased before saving.' })
    @ValidateIf((_, v) => v !== null)
    @IsString()
    @MaxLength(253)
    @Matches(/^(?=.{3,253}$)([a-z0-9-]+\.)+[a-z]{2,}$/i, { message: 'Enter a tracking domain like links.agency.com' })
    tracking_domain: string | null;
}

export class CreateSenderIdentityDto {
    @ApiProperty({ enum: CommChannel, description: 'Channel of the identity: `EMAIL` or `SMS`. Cannot be changed later.' })
    @IsEnum(CommChannel)
    channel: CommChannel;

    @ApiProperty({ description: 'Email address, or for SMS an E.164 number (e.g. `+306912345678`) or an alphanumeric sender id of 3 to 11 characters.', example: 'hello@agency.com' })
    @IsString()
    @MinLength(3)
    @MaxLength(254)
    address: string;

    @ApiProperty({ required: false, example: 'Agency team', description: 'Sender name shown to recipients.' })
    @IsOptional()
    @IsString()
    @MaxLength(120)
    display_name?: string;

    @ApiProperty({ required: false, example: 'support@agency.com', description: 'Address replies go to, when different from the sending address.' })
    @IsOptional()
    @IsString()
    @MaxLength(254)
    reply_to_address?: string;

    @ApiProperty({ required: false, description: 'Branch the identity belongs to (UUID). Messages of that branch prefer it as their default sender.' })
    @IsOptional()
    @IsUUID()
    branch_id?: string;

    @ApiProperty({ required: false, description: 'Make this the default sender of its channel, replacing the current default. The first identity of a channel becomes the default automatically.' })
    @IsOptional()
    @IsBoolean()
    is_default?: boolean;
}

export class UpdateSenderIdentityDto extends PartialType(CreateSenderIdentityDto) { }

export const CreateSenderIdentitySchema = z.object({
    channel: z.nativeEnum(CommChannel),
    address: z.string().min(3).max(254),
    display_name: z.string().max(120).optional(),
    reply_to_address: z.string().max(254).optional(),
    branch_id: z.string().uuid().optional(),
    is_default: z.boolean().optional(),
});
export const UpdateSenderIdentitySchema = CreateSenderIdentitySchema.partial();

const DOMAIN_RE = /^(?=.{3,253}$)([a-z0-9-]+\.)+[a-z]{2,}$/i;
export const CreateSenderDomainSchema = z.object({
    domain: z.string().regex(DOMAIN_RE, 'Enter a domain like mail.agency.com').describe('Domain or subdomain to send email from, e.g. mail.agency.com.'),
    tracking_domain: z.string().max(253).regex(DOMAIN_RE, 'Enter a tracking domain like links.agency.com').optional().describe('Custom domain for tracked links and the open pixel (publish its TRACKING CNAME record, then verify).'),
});
export const UpdateSenderDomainSchema = z.object({
    tracking_domain: z.string().max(253).regex(DOMAIN_RE, 'Enter a tracking domain like links.agency.com').nullable().describe('Custom tracking domain; null removes it. A new value starts unverified.'),
});
