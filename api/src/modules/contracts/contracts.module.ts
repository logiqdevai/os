import { FilesModule } from '../files/files.module';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { OrgMailModule } from '@/modules/communications/delivery/org-mail.module';
import { NumberingModule } from '@/modules/numbering/numbering.module';
import { ContractsController } from './contracts/contracts.controller';
import { ContractsService } from './contracts/contracts.service';
import { ContractLibraryController } from './library/library.controller';
import { ContractLibraryService } from './library/library.service';
import { ContractVersionsController } from './versions/versions.controller';
import { ContractVersionsService } from './versions/versions.service';
import { ContractObligationsController } from './obligations/obligations.controller';
import { ContractObligationsService } from './obligations/obligations.service';
import { SignaturesController } from './signatures/signatures.controller';
import { SignaturesService } from './signatures/signatures.service';
import { ContractMailerService } from './shared/contract-mailer.service';
import { ContractsMcp } from './contracts.mcp';
import { ContractPdfService } from './shared/contract-pdf.service';
import { PdfModule } from '../../shared/services/pdf/pdf.module';
import { CommunicationsModule } from '../communications/communications.module';
import { SignatureRemindersService } from './signatures/signature-reminders.service';
import { ContractAnalyticsService } from './contracts/contract-analytics.service';
import { ContractLifecycleService } from './contracts/contract-lifecycle.service';
import { ContractAiService } from './ai/contract-ai.service';
import { ContractAiController } from './ai/contract-ai.controller';
import { ContractsStarterData } from './contracts.starter-data';
import { ContractsTrash } from './contracts.trash';
import { ContractsSearch } from './contracts.search';
import { PublicSigningController } from './signatures/public-signing.controller';
import { ContractVariablesService } from './shared/contract-variables.service';
import { ContractPartyDefaultsService } from './contracts/contract-party-defaults.service';

/** 04 Contracts — records, library, versions/review/approval, obligations, in-house e-signature (also usable by 03). */
@Module({
    imports: [ConfigModule, OrgMailModule, NumberingModule, FilesModule, PdfModule, CommunicationsModule],
    controllers: [ContractLibraryController, ContractsController, ContractVersionsController, ContractObligationsController, SignaturesController, PublicSigningController, ContractAiController],
    providers: [ContractsService, ContractLibraryService, ContractVersionsService, ContractObligationsService, SignaturesService, ContractMailerService, ContractsMcp, ContractsStarterData, ContractPdfService, SignatureRemindersService, ContractAnalyticsService, ContractLifecycleService, ContractAiService, ContractsTrash, ContractsSearch, ContractVariablesService, ContractPartyDefaultsService],
    exports: [ContractsService, SignaturesService, ContractPdfService, ContractVariablesService],
})
export class ContractsModule { }
