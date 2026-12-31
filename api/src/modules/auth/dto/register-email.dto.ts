import { IsEmail, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RegisterEmailDto {
    @ApiProperty({ description: 'Email address for the new account; stored lowercase. Must match the invited address when `invitation_token` is sent.', example: 'user@example.com', format: 'email' })
    @IsEmail()
    @MaxLength(254)
    email: string;

    @ApiProperty({ description: "Password (8–128 characters). When joining through an invitation it must also meet that organization's password policy.", example: 'correct-horse-battery', minLength: 8 })
    @IsString()
    @MinLength(8)
    @MaxLength(128)
    password: string;

    @ApiProperty({ example: 'Anna', description: 'Given name.' })
    @IsString()
    @MinLength(1)
    @MaxLength(80)
    first_name: string;

    @ApiProperty({ example: 'Meyer', description: 'Family name. The display name becomes first and last name.' })
    @IsString()
    @MinLength(1)
    @MaxLength(80)
    last_name: string;

    @ApiProperty({ description: 'Name of the agency (creates the organization). Omit when joining through an invitation.', required: false, example: 'Logiqdev' })
    @IsOptional()
    @IsString()
    @MinLength(2)
    @MaxLength(120)
    organization_name?: string;

    @ApiProperty({ description: "Browser IANA timezone; saved on the user and as the new organization's default", required: false, example: 'Europe/Athens' })
    @IsOptional()
    @IsString()
    @MaxLength(64)
    timezone?: string;

    @ApiProperty({ description: 'Country of the new organization (ISO 3166-1 alpha-2); seeds its tax rates', required: false, example: 'GR' })
    @IsOptional()
    @Matches(/^[A-Za-z]{2}$/, { message: 'Use a two-letter country code' })
    country?: string;

    @ApiProperty({ description: 'Token from an invitation link. The invitation is accepted as part of registration.', required: false })
    @IsOptional()
    @IsString()
    @MaxLength(256)
    invitation_token?: string;
}
