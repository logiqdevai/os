import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { EmailConfig } from '@/integrations/notifications/config/email.config';
import { CreateEmail, EmailTemplate } from '../interfaces/mail.interface';
import { ResendConfig } from './config/resend.config';
import { TemplateService } from '../templates/templates.service';

/**
 * PLATFORM system email (RESEND_API_KEY env, from info@logiqdev.com): only for account email that belongs to no
 * organization, such as password reset. Everything an organization sends goes through its own email connection
 * (OrgMailService, Admin → Integrations).
 */
@Injectable()
export class ResendAdapter {
  private readonly logger = new Logger(ResendAdapter.name);

  constructor(
    private readonly resendConfig: ResendConfig,
    private readonly templateService: TemplateService,
  ) { }

  public async sendEmail(createEmail: CreateEmail) {
    try {
      const resendClient = this.resendConfig.getResendClient();
      let html = createEmail.html;

      if (createEmail.template_id) {
        html = await this.templateService.renderTemplate(
          createEmail.template_id as EmailTemplate,
          createEmail.dynamic_template_data ?? {},
        );
      }

      return await resendClient.emails.send({
        from: createEmail.from || EmailConfig.from,
        to: createEmail.to,
        subject: createEmail.subject,
        text: createEmail.text,
        html,
        cc: createEmail.cc,
        bcc: createEmail.bcc,
        replyTo: createEmail.replyTo,
        headers: createEmail.headers,
      });
    } catch (error) {
      this.logger.error(error);
      throw new InternalServerErrorException('Failed to send email with Resend');
    }
  }
}
