import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { TicketPriority } from 'generated/prisma';
import { z } from 'zod';

export class SlaTargetDto {
    @ApiProperty({ enum: TicketPriority, description: 'Ticket priority these targets apply to. Each priority may appear once.' })
    @IsEnum(TicketPriority)
    priority: TicketPriority;

    @ApiProperty({ required: false, nullable: true, description: 'Time to the first agent reply, in minutes (up to one year). `null`: not tracked.', example: 120 })
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(525600)
    first_response_minutes?: number | null;

    @ApiProperty({ required: false, nullable: true, description: 'Time to answer each later customer message, in minutes. `null`: not tracked.', example: 240 })
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(525600)
    next_response_minutes?: number | null;

    @ApiProperty({ required: false, nullable: true, description: 'Time from ticket creation to resolution, in minutes. Must be at least `first_response_minutes`. `null`: not tracked.', example: 1440 })
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(525600)
    resolution_minutes?: number | null;
}

export class CreateSlaPolicyDto {
    @ApiProperty({ example: 'Premium clients', description: 'Policy name, unique in the organization.' })
    @IsString()
    @MinLength(1)
    @MaxLength(120)
    name: string;

    @ApiProperty({ required: false, description: 'What the policy is for.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    description?: string;

    @ApiProperty({ required: false, description: 'Make this the default policy, used when no other policy applies. Clears the flag on the previous default.' })
    @IsOptional()
    @IsBoolean()
    is_default?: boolean;

    @ApiProperty({ required: false, description: 'Count target time only during the organization business hours and working days. Default: `false` (calendar time).' })
    @IsOptional()
    @IsBoolean()
    use_business_hours?: boolean;

    @ApiProperty({ required: false, description: 'When the policy applies automatically: lists under `categories` (category IDs), `channel_types`, `company_ids`, `ticket_types` and `priorities`. A ticket matches when it matches every non-empty list. A policy without any condition never matches automatically.', example: { company_ids: ['3f1c2a4e-8b7d-4c1e-9a2b-5d6e7f8a9b0c'], priorities: ['HIGH', 'URGENT'] } })
    @IsOptional()
    @IsObject()
    conditions?: Record<string, string[]>;

    @ApiProperty({ required: false, example: 80, description: 'Percentage of a target time after which the ticket is flagged at risk (1 to 100). Default: 80.' })
    @IsOptional()
    @IsNumber()
    @Min(1)
    @Max(100)
    at_risk_threshold_percent?: number;

    @ApiProperty({ required: false, type: [String], description: 'IDs of escalation rules linked to the policy. Stored, but not applied by the API yet.' })
    @IsOptional()
    @IsArray()
    @IsUUID('all', { each: true })
    escalation_rule_ids?: string[];

    @ApiProperty({ type: [SlaTargetDto], description: 'Targets per priority, up to one entry for each of the four priorities. Priorities without an entry are not tracked.' })
    @IsArray()
    @ArrayMaxSize(4)
    @ValidateNested({ each: true })
    @Type(() => SlaTargetDto)
    targets: SlaTargetDto[];
}

export class UpdateSlaPolicyDto extends PartialType(CreateSlaPolicyDto) { }

export const SlaPolicySchema = z.object({
    name: z.string().min(1).max(120),
    description: z.string().max(2000).optional(),
    is_default: z.boolean().optional(),
    use_business_hours: z.boolean().optional(),
    conditions: z.record(z.string(), z.array(z.string())).optional(),
    at_risk_threshold_percent: z.number().min(1).max(100).optional(),
    targets: z.array(z.object({
        priority: z.nativeEnum(TicketPriority),
        first_response_minutes: z.number().int().min(1).nullable().optional(),
        next_response_minutes: z.number().int().min(1).nullable().optional(),
        resolution_minutes: z.number().int().min(1).nullable().optional(),
    })).max(4),
});
