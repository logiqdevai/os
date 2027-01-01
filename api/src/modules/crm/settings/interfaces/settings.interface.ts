import { CrmDealType, CrmLeadSource, CrmLeadStatus, CrmLifecycleStage, CrmLossReason, Prisma } from 'generated/prisma';

export type SharedColumns = keyof CrmLeadSource & keyof CrmLeadStatus & keyof CrmLifecycleStage & keyof CrmLossReason & keyof CrmDealType;

/** One option of any kind: the columns every kind has, plus the flags only some kinds have (is_default, color, …). */
export type CrmSettingItem = Pick<CrmLeadSource, SharedColumns> &
    Partial<Omit<CrmLeadSource, SharedColumns>> & Partial<Omit<CrmLeadStatus, SharedColumns>> & Partial<Omit<CrmLifecycleStage, SharedColumns>> & Partial<Omit<CrmLossReason, SharedColumns>>;

/** The option tables behind one interface (their Prisma delegates differ only in the flag columns). */
export type Delegate = {
    findMany: (args: object) => Promise<CrmSettingItem[]>;
    findFirst: (args: object) => Promise<CrmSettingItem | null>;
    create: (args: object) => Promise<CrmSettingItem>;
    update: (args: object) => Promise<CrmSettingItem>;
    updateMany: (args: object) => Promise<Prisma.BatchPayload>;
};
