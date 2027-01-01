import { Module } from '@nestjs/common';
import { OrgMailModule } from '@/modules/communications/delivery/org-mail.module';
import { NumberingModule } from '@/modules/numbering/numbering.module';
import { ContractsModule } from '@/modules/contracts/contracts.module';
import { TasksModule } from '@/modules/tasks/tasks.module';
import { ProjectsModule } from '@/modules/projects/projects.module';
import { ProposalProjectService } from './proposal-project.service';
import { ProposalsStarterData } from './proposals.starter-data';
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
import { ProposalVariablesService } from './proposal-variables.service';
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
    imports: [NumberingModule, OrgMailModule, ContractsModule, FilesModule, PdfModule, CommunicationsModule, TasksModule, ProjectsModule],
    controllers: [ProposalsController, ProposalTemplatesController, ProposalApprovalRulesController, PublicProposalsController],
    providers: [ProposalsService, ProposalFlowService, ProposalPublicService, ProposalTemplatesService, ProposalMailer, ProposalsMcp, ProposalsJobs, ProposalPdfService, ProposalVariablesService, ProposalRemindersService, ProposalTrackingService, ProposalAiService, ProposalsTrash, ProposalsSearch, ProposalProjectService, ProposalsStarterData],
    exports: [ProposalsService, ProposalFlowService, ProposalPdfService],
})
export class ProposalsModule { }
