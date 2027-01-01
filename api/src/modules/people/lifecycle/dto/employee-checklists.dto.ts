import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsUUID } from 'class-validator';

export class StartEmployeeChecklistDto {
    @ApiProperty({ description: 'Onboarding or offboarding checklist to start (from List startable checklists).' }) @IsUUID() checklist_id: string;
    @ApiPropertyOptional({ description: 'Deadline for the whole run (ISO 8601 date or date-time).', example: '2026-03-31' }) @IsOptional() @IsDateString() due_at?: string;
}
