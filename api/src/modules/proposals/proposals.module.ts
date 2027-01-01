import { Module } from '@nestjs/common';
import { OrgMailModule } from '@/modules/communications/delivery/org-mail.module';
import { NumberingModule } from '@/modules/numbering/numbering.module';
import { ContractsModule } from '@/modules/contracts/contracts.module';
import { TasksModule } from '@/modules/tasks/tasks.module';
import { ProposalsController } from './proposals.controller';
import { ProposalTemplatesController } from './proposal-templates.controller';
import { PublicProposalsController } from './public-proposals.controller';
import { ProposalsService } from './proposals.service';
import { ProposalFlowService } from './proposal-flow.service';
import { ProposalPublicService } from './proposal-public.service';
import { ProposalTemplatesService } from './proposal-templates.service';
import { ProposalMailer } from './proposal-mailer.service';
import { ProposalsMcp } from './proposals.mcp';
import { ProposalsJobs } from './proposals.jobs';
import { ProposalPdfService } from './proposal-pdf.service';
import { PdfModule } from '@/shared/services/pdf/pdf.module';
import { CommunicationsModule } from '@/modules/communications/communications.module';
import { ProposalRemindersService } from './proposal-reminders.service';
import { ProposalTrackingService } from './proposal-tracking.service';
import { ProposalAiService } from './proposal-ai.service';
import { ProposalsTrash } from './proposals.trash';
import { ProposalsSearch } from './proposals.search';
import { FilesModule } from '@/modules/files/files.module';
import { ProposalApprovalRulesController } from './proposal-approval-rules.controller';

/** 03 Proposals & Quotations (docs/features/03-proposal-quotation-generator.md). */
@Module({
    imports: [NumberingModule, OrgMailModule, ContractsModule, FilesModule, PdfModule, CommunicationsModule, TasksModule],
    controllers: [ProposalsController, ProposalTemplatesController, ProposalApprovalRulesController, PublicProposalsController],
    providers: [ProposalsService, ProposalFlowService, ProposalPublicService, ProposalTemplatesService, ProposalMailer, ProposalsMcp, ProposalsJobs, ProposalPdfService, ProposalRemindersService, ProposalTrackingService, ProposalAiService, ProposalsTrash, ProposalsSearch],
    exports: [ProposalsService, ProposalFlowService, ProposalPdfService],
})
export class ProposalsModule { }
