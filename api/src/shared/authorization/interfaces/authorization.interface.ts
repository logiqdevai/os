import { ModuleKey, PermissionEffect } from 'generated/prisma';

/** One permission of a system role as edited by an organization (RoleTemplateOverride). */
export interface TemplateOverridePermission {
    effect: PermissionEffect;
    permission: { id: string; key: string; module: ModuleKey };
}
