import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MaxLength } from 'class-validator';

export class SsoDiscoverDto {
    @ApiProperty({ example: 'ana@agency.com', description: 'Email address the person wants to sign in with.' }) @IsEmail() @MaxLength(320) email: string;
    /** In-app path to open after signing in. */
    @ApiProperty({ required: false, example: '/crm/deals', description: 'In-app path (starting with `/`) to open after signing in.' }) @IsOptional() @IsString() @MaxLength(500) next?: string;
}

export class SsoExchangeDto {
    @ApiProperty({ description: 'Single-use token from the `sso_token` URL fragment the browser lands on after the identity provider.' }) @IsString() @MaxLength(4000) token: string;
}
