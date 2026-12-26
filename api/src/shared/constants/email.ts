import { EmailTemplates } from '@/integrations/notifications/smtp/interfaces/mail.interfaces';

export const EmailConfig = {
    /** Sender of platform system email (password reset). Organization email uses the org's own connection. */
    from: 'info@logiqdev.com',
    templates: {
        waitlist: {
            subject: 'Project - Waitlist',
            template_id: EmailTemplates.WAITLIST,
        },
        password_reset: {
            subject: 'Reset your password',
            template_id: EmailTemplates.PASSWORD_RESET,
        },
    }
}
