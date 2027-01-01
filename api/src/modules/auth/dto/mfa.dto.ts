import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, Length, MaxLength } from 'class-validator';

export class TotpCodeDto {
    @ApiProperty({ example: '123456', description: 'Current 6-digit code from the authenticator app.' }) @IsString() @Length(6, 8)
    code: string;
}

export class MfaFactorDto {
    @ApiProperty({ required: false, example: '123456', description: 'Current code from the authenticator app. Send this or `recovery_code`.' }) @IsOptional() @IsString() @Length(6, 8)
    code?: string;

    @ApiProperty({ required: false, example: 'abcde-fghjk', description: 'One of your recovery codes, used instead of `code`. Each recovery code works once.' }) @IsOptional() @IsString() @MaxLength(24)
    recovery_code?: string;
}

export class MfaVerifyDto extends MfaFactorDto {
    @ApiProperty({ description: '`mfa_token` returned by `POST /auth/email/login` or `POST /auth/sso/exchange`. Valid for 5 minutes.' }) @IsString() @MaxLength(2000)
    mfa_token: string;
}
