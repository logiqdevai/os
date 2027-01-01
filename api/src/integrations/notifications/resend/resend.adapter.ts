import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { EmailConfig } from '@/integrations/notifications/config/email.config';
import { CreateEmail } from '../interfaces/mail.interface';
import { ResendConfig } from './config/resend.config';

/**
 * PLATFORM system email (RESEND_API_KEY env, from info@logiqdev.com): only for account email that belongs to no
 * organization, such as password reset. Everything an organization sends goes through its own email connection
 * (OrgMailService, Admin → Integrations).
 */
@Injectable()
export class ResendAdapter {
  private readonly logger = new Logger(ResendAdapter.name);

  constructor(private readonly resendConfig: ResendConfig) { }

  /** Returns the Resend email id; throws when Resend rejects the email (the SDK reports errors instead of throwing). */
  public async sendEmail(createEmail: CreateEmail): Promise<{ id: string | null }> {
    let result: Awaited<ReturnType<ReturnType<ResendConfig['getResendClient']>['emails']['send']>>;
    try {
      result = await this.resendConfig.getResendClient().emails.send({
        from: createEmail.from || EmailConfig.from,
        to: createEmail.to,
        subject: createEmail.subject,
        text: createEmail.text,
        html: createEmail.html,
        cc: createEmail.cc,
        bcc: createEmail.bcc,
        replyTo: createEmail.replyTo,
        headers: createEmail.headers,
      });
    } catch (error) {
      this.logger.error(error);
      throw new InternalServerErrorException('Failed to send email with Resend');
    }
    if (result.error) {
      this.logger.error(`Resend rejected the email: ${result.error.message}`);
      throw new InternalServerErrorException('Failed to send email with Resend');
    }
    return { id: result.data?.id ?? null };
  }
}
