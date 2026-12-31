import { IsEmail, IsString, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LoginEmailDto {
    @ApiProperty({
        description: 'Email address of the account (case-insensitive).',
        example: 'user@example.com',
        format: 'email'
    })
    @IsEmail()
    @MaxLength(254)
    email: string;

    @ApiProperty({
        description: 'Account password.',
        example: 'password123'
    })
    @IsString()
    @MaxLength(256)
    password: string;
}