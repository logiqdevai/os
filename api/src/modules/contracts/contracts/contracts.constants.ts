import { ContractStatus } from 'generated/prisma';

export const LIVE_CONTRACT_STATUSES: ContractStatus[] = [ContractStatus.ACTIVE, ContractStatus.EXPIRING, ContractStatus.FULLY_SIGNED];
