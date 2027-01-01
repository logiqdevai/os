import { decryptSecret, encryptSecret } from '@/shared/utils/crypto/secret-box.utils';
import { SsoSessionLink } from './interfaces/sso-session-link.interface';

export const sealSsoSessionLink = (link: SsoSessionLink) => encryptSecret(JSON.stringify(link));

export function openSsoSessionLink(sealed: unknown): SsoSessionLink | null {
    if (typeof sealed !== 'string' || !sealed) return null;
    try {
        const link = JSON.parse(decryptSecret(sealed)) as SsoSessionLink;
        return link?.sso_configuration_id && link.subject ? link : null;
    } catch {
        return null;
    }
}

/** UserSession columns for a link (the ID token is stored encrypted). */
export const ssoSessionColumns = (link: SsoSessionLink | null) =>
    link
        ? {
            sso_configuration_id: link.sso_configuration_id,
            sso_subject: link.subject.slice(0, 1000),
            sso_session_index: link.session_index?.slice(0, 500) ?? null,
            sso_name_id_format: link.name_id_format?.slice(0, 300) ?? null,
            sso_id_token_encrypted: link.id_token ? encryptSecret(link.id_token) : null,
        }
        : {};
