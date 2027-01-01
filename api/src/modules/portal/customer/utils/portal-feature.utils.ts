import { ForbiddenException } from '@nestjs/common';
import { PortalContext, PortalFeature } from '@/modules/portal/common/portal-context';

/** 403 when the organization switched this part of the portal off. */
export function assertPortalFeature(p: PortalContext, feature: PortalFeature) {
    if (!p.features[feature]) throw new ForbiddenException({ message: 'This part of the portal is switched off', code: 'portal_feature_disabled', feature });
}
