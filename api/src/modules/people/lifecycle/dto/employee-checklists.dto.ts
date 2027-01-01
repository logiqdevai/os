import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsUUID } from 'class-validator';
import { z } from 'zod';
import { zDateOrDateTime } from '../../common/people.params';

export class StartEmployeeChecklistDto {
    @ApiProperty({ description: 'Onboarding or offboarding checklist to start (from List startable checklists).' }) @IsUUID() checklist_id: string;
    @ApiPropertyOptional({ description: 'Deadline for the whole run (ISO 8601 date or date-time).', example: '2026-03-31' }) @IsOptional() @IsDateString() due_at?: string;
}

export const StartEmployeeChecklistSchema = z.object({
    employee_id: z.string().uuid(),
    checklist_id: z.string().uuid().describe('From employees_checklists_available_list.'),
    due_at: zDateOrDateTime.optional().describe('Deadline for the whole run.'),
});
