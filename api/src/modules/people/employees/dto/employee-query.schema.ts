import { z } from 'zod';
import { EmployeeAvailabilityStatus, EmployeeWorkLocation, EmploymentStatus, EmploymentType, SkillProficiency } from 'generated/prisma';
import { BaseListQuerySchema, boolish, csv } from '@/shared/utils/pagination/pagination.utils';

export const EmployeeQuerySchema = BaseListQuerySchema.extend({
    status: csv(z.nativeEnum(EmploymentStatus)).meta({ description: 'Only employees in these employment statuses. Comma-separated list.', example: 'ACTIVE,ONBOARDING' }),
    employment_type: z.nativeEnum(EmploymentType).optional().describe('Only employees with this employment type.'),
    department_team_id: z.string().uuid().optional().describe('Only employees in this department (team ID).'),
    branch_id: z.string().uuid().optional().describe('Only employees whose primary branch is this branch.'),
    manager_employee_id: z.string().uuid().optional().describe('Only direct reports of this manager (employee ID).'),
    availability: z.nativeEnum(EmployeeAvailabilityStatus).optional().describe('Only employees with this current availability status.'),
    work_location: z.nativeEnum(EmployeeWorkLocation).optional().describe('Only employees with this work location.'),
    skill_id: z.string().uuid().optional().describe('Only employees who have this skill.'),
    min_proficiency: z.nativeEnum(SkillProficiency).optional().describe('With `skill_id`: only employees at this proficiency level or higher (BEGINNER < INTERMEDIATE < ADVANCED < EXPERT).'),
    archived: boolish.describe('`true` returns only archived employees; `false` or omitted returns only employees that are not archived.'),
});
export type EmployeeQuery = z.infer<typeof EmployeeQuerySchema>;

export const DirectoryQuerySchema = BaseListQuerySchema.extend({
    department_team_id: z.string().uuid().optional().describe('Only people in this department (team ID).'),
    branch_id: z.string().uuid().optional().describe('Only people whose primary branch is this branch.'),
    skill_id: z.string().uuid().optional().describe('Only people who have this skill.'),
    availability: z.nativeEnum(EmployeeAvailabilityStatus).optional().describe('Only people with this current availability status.'),
});
export type DirectoryQuery = z.infer<typeof DirectoryQuerySchema>;

export const ChangeRequestQuerySchema = BaseListQuerySchema.extend({
    status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']).optional().describe('Only requests in this status.'),
    employee_id: z.string().uuid().optional().describe('Only requests for this employee.'),
});
export type ChangeRequestQuery = z.infer<typeof ChangeRequestQuerySchema>;
