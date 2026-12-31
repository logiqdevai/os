import { IsString, MinLength, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ResetPasswordDto {
    @ApiProperty({
        description: 'Password reset token from the link in the reset email.',
        example: 'a1b2c3d4e5f6...',
    })
    @IsString()
    @MinLength(1)
    @MaxLength(256)
    token: string;

    @ApiProperty({
        description: "New password (8–128 characters). It must also meet the password rules of the user's organizations, which may require more.",
        example: 'newpassword123',
        minLength: 8,
    })
    @IsString()
    @MinLength(8)
    @MaxLength(128)
    password: string;
}
