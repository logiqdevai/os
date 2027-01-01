import { ApiProperty } from '@nestjs/swagger';
import { WikiPermissionLevel, WikiPrincipalType } from 'generated/prisma';
import { IsEnum, IsUUID } from 'class-validator';

export class SpaceMemberLevelDto {
    @ApiProperty({ enum: WikiPrincipalType, description: 'Who gets access: a member (`MEMBERSHIP`), a `TEAM`, a `DEPARTMENT`, a `BRANCH` or a `ROLE`.' })
    @IsEnum(WikiPrincipalType)
    principal_type: WikiPrincipalType;

    @ApiProperty({ description: 'ID of the member, team, department, branch or role (UUID).' })
    @IsUUID()
    principal_id: string;

    @ApiProperty({ enum: WikiPermissionLevel, description: '`VIEW` reads pages, `COMMENT` also comments, `EDIT` also creates and edits pages, `MANAGE` also manages the space and its access.' })
    @IsEnum(WikiPermissionLevel)
    level: WikiPermissionLevel;
}
