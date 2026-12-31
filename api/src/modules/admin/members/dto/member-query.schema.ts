import { z } from 'zod';
import { MembershipStatus, MembershipType } from 'generated/prisma';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

export const MemberQuerySchema = BaseListQuerySchema.extend({
    status: z.nativeEnum(MembershipStatus).optional().describe('Only members with this status: INVITED, ACTIVE, SUSPENDED or DEACTIVATED (offboarded).'),
    type: z.nativeEnum(MembershipType).optional().describe('Only members of this type: INTERNAL, EXTERNAL_COLLABORATOR or GUEST.'),
    branch_id: z.string().uuid().optional().describe('Only current members of this branch (UUID).'),
    team_id: z.string().uuid().optional().describe('Only current members of this team (UUID).'),
    role_id: z.string().uuid().optional().describe('Only members with an active assignment of this role (UUID), at any scope.'),
});

export type MemberQuery = z.infer<typeof MemberQuerySchema>;
