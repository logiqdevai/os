import { ApiProperty, PartialType } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { SupportIncidentSeverity, SupportIncidentStatus, SupportIncidentUpdateStatus } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

export const IncidentQuerySchema = BaseListQuerySchema.extend({
    status: z.nativeEnum(SupportIncidentStatus).optional().describe('Only incidents in this status.'),
    severity: z.nativeEnum(SupportIncidentSeverity).optional().describe('Only incidents with this severity.'),
});
export type IncidentQuery = z.infer<typeof IncidentQuerySchema>;

export class CreateIncidentDto {
    @ApiProperty({ example: 'Checkout errors for EU customers', description: 'Short title of the problem.' })
    @IsString()
    @MinLength(1)
    @MaxLength(200)
    title: string;

    @ApiProperty({ required: false, description: 'Details of the problem and its impact.' })
    @IsOptional()
    @IsString()
    @MaxLength(10000)
    description?: string;

    @ApiProperty({ required: false, enum: SupportIncidentSeverity, description: 'Customer impact: `MINOR`, `MAJOR` or `CRITICAL`. Default: `MINOR`.' })
    @IsOptional()
    @IsEnum(SupportIncidentSeverity)
    severity?: SupportIncidentSeverity;

    @ApiProperty({ required: false, type: [String], description: 'Names of the affected services or features. Replaces the list.', example: ['Checkout', 'Payments API'] })
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    affected_services?: string[];

    @ApiProperty({ required: false, type: [String], description: 'Tickets to link to the incident (IDs, up to 500). On update they are added to the existing ones.' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(500)
    @IsUUID('all', { each: true })
    ticket_ids?: string[];

    @ApiProperty({ required: false, description: 'Member who owns the incident (membership ID). Default: you.' })
    @IsOptional()
    @IsUUID()
    owner_membership_id?: string;

    @ApiProperty({ required: false, description: 'Project the incident affects (ID).' })
    @IsOptional()
    @IsUUID()
    project_id?: string;
}

export class UpdateIncidentDto extends PartialType(CreateIncidentDto) {
    @ApiProperty({ required: false, enum: SupportIncidentStatus, description: '`CONFIRMED`, `DISMISSED` or `RESOLVED` (sets `resolved_at`). `DETECTED` marks a suspected incident that is not confirmed yet.' })
    @IsOptional()
    @IsEnum(SupportIncidentStatus)
    status?: SupportIncidentStatus;
}

export class IncidentTicketsDto {
    @ApiProperty({ type: [String], description: 'Tickets to link to the incident (IDs, up to 500).' })
    @IsArray()
    @ArrayMaxSize(500)
    @IsUUID('all', { each: true })
    ticket_ids: string[];
}

export class IncidentUpdateDto {
    @ApiProperty({ enum: SupportIncidentUpdateStatus, description: 'Stage of the incident: `INVESTIGATING`, `IDENTIFIED`, `MONITORING` or `RESOLVED`. `RESOLVED` also resolves the incident.' })
    @IsEnum(SupportIncidentUpdateStatus)
    status: SupportIncidentUpdateStatus;

    @ApiProperty({ description: 'Text of the update.' })
    @IsString()
    @MinLength(1)
    @MaxLength(10000)
    body: string;

    @ApiProperty({ required: false, description: 'Publish the update to customers in the portal. Needs `support.incidents.publish`. Default: `false` (internal).' })
    @IsOptional()
    @IsBoolean()
    customer_visible?: boolean;
}

// --- Zod twins for MCP (same fields and rules as the REST bodies) ----------------------------------

const incidentFields = {
    title: z.string().min(1).max(200),
    description: z.string().max(10000).optional(),
    severity: z.nativeEnum(SupportIncidentSeverity).optional(),
    affected_services: z.array(z.string()).optional().describe('Names of the affected services or features; replaces the list'),
    ticket_ids: z.array(z.string().uuid()).max(500).optional().describe('Tickets to link (up to 500); on update they are added to the existing ones'),
    owner_membership_id: z.string().uuid().optional().describe('Member who owns the incident (membership ID)'),
    project_id: z.string().uuid().optional(),
};
export const CreateIncidentSchema = z.object(incidentFields);
export const UpdateIncidentSchema = z.object(incidentFields).partial().extend({
    id: z.string().uuid(),
    status: z.nativeEnum(SupportIncidentStatus).optional(),
});
export const IncidentTicketsSchema = z.object({ id: z.string().uuid(), ticket_ids: z.array(z.string().uuid()).max(500).describe('Tickets to attach') });
export const IncidentUpdateSchema = z.object({
    id: z.string().uuid(),
    status: z.nativeEnum(SupportIncidentUpdateStatus),
    body: z.string().min(1).max(10000),
    customer_visible: z.boolean().optional().describe('Publish the update to customers in the portal (needs support.incidents.publish). Default false (internal)'),
});
