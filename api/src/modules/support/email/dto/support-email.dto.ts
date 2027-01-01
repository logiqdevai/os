import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class SetInboundSecretDto {
    @ApiProperty({ required: false, description: 'Signing secret of your Resend inbound webhook (starts with `whsec_`). Omit it to have a secret generated for SendGrid Inbound Parse or a generic forwarder.', example: 'whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw' })
    @IsOptional()
    @IsString()
    @MinLength(16)
    @MaxLength(200)
    secret?: string;
}
