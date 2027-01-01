import { Logger, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ResendConfig } from './config/resend.config';
import { ResendAdapter } from './resend.adapter';
import { ResendMailService } from './services/resend-mail.service';

@Module({
  imports: [ConfigModule],
  providers: [ResendMailService, ResendConfig, ResendAdapter, Logger],
  exports: [ResendMailService],
})
export class ResendModule {}
