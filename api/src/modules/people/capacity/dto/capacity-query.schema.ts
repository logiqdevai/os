import { z } from 'zod';
import { EmployeeCapacityStatus } from 'generated/prisma';

export const CapacityQuerySchema = z.object({
    from: z.string().date().optional().meta({ description: 'Any day of the first week (`YYYY-MM-DD`); the period starts on that week\'s Monday. Defaults to the current week.', example: '2026-03-02' }),
    weeks: z.coerce.number().int().min(1).max(12).optional().default(4).meta({ description: 'Number of weeks to return (1–12). Defaults to 4.', example: 4 }),
    team_id: z.string().uuid().optional().describe('Only employees in this department or team.'),
    branch_id: z.string().uuid().optional().describe('Only employees whose primary branch is this branch.'),
    status: z.nativeEnum(EmployeeCapacityStatus).optional().describe('Only employees with at least one week in this capacity status.'),
    employee_id: z.string().uuid().optional().describe('Only this employee.'),
});

export type CapacityQuery = z.infer<typeof CapacityQuerySchema>;
