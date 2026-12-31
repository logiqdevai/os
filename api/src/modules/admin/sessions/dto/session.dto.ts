import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { z } from 'zod';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

/** GET /sessions — active sessions of the organization's members. */
export const SessionQuerySchema = BaseListQuerySchema.extend({
    member_id: z.string().uuid().optional().describe('Only sessions of this member (membership ID, UUID).'),
});
export type SessionQuery = z.infer<typeof SessionQuerySchema>;

export class RevokeSessionDto {
    @ApiProperty({ required: false, example: 'Lost laptop', description: 'Why the session is being ended, up to 200 characters. Stored on the session and in the audit event.' })
    @IsOptional()
    @IsString()
    @MaxLength(200)
    reason?: string;
}

export class RevokeAllSessionsDto extends RevokeSessionDto {
    @ApiProperty({ required: false, description: 'Only this member’s sessions (membership ID). Omit to revoke every session in your scope; your own current session is always kept.' })
    @IsOptional()
    @IsUUID()
    member_id?: string;
}

/** Zod twins for the MCP tools. */
export const RevokeSessionSchema = z.object({ id: z.string().uuid(), reason: z.string().max(200).optional() });
export const RevokeAllSessionsSchema = z.object({ member_id: z.string().uuid().optional(), reason: z.string().max(200).optional() });
