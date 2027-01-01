import { Module } from '@nestjs/common';
import { DocsAccessService } from './docs-access.service';
import { DocsSpacesService } from './services/spaces.service';
import { DocsPagesService } from './services/pages.service';
import { DocsTemplatesService } from './services/templates.service';
import { DocsChecklistsService } from './services/checklists.service';
import { DocsFormsService } from './services/forms.service';
import { DocsPollsService } from './services/polls.service';
import { DocsPollsController } from './controllers/polls.controller';
import { DocsSpacesController } from './controllers/spaces.controller';
import { DocsPagesController } from './controllers/pages.controller';
import { DocsTemplatesController } from './controllers/templates.controller';
import { DocsChecklistsController } from './controllers/checklists.controller';
import { DocsFormsController } from './controllers/forms.controller';
import { DocsPublicFormsController } from './controllers/public-forms.controller';
import { DocsMcp } from './docs.mcp';
import { DocsWorkMcp } from './docs-work.mcp';
import { DocsTrash } from './docs.trash';
import { DocsSearch } from './docs.search';
import { AiIntegrationModule } from '@/integrations/ai/ai.module';
import { FilesModule } from '@/modules/files/files.module';
import { DocsAiService } from './services/docs-ai.service';
import { DocsTransferService } from './services/docs-transfer.service';
import { DocsAiController } from './controllers/docs-ai.controller';
import { DocsTransferController } from './controllers/transfer.controller';

/** 15 Business Docs — spaces, pages, templates, checklists, forms, polls. Services are exported for automation (20) and other modules. */
@Module({
    imports: [AiIntegrationModule, FilesModule],
    controllers: [DocsAiController, DocsTransferController, DocsSpacesController, DocsPagesController, DocsTemplatesController, DocsChecklistsController, DocsFormsController, DocsPollsController, DocsPublicFormsController],
    providers: [DocsAccessService, DocsSpacesService, DocsPagesService, DocsTemplatesService, DocsChecklistsService, DocsFormsService, DocsPollsService, DocsAiService, DocsTransferService, DocsMcp, DocsWorkMcp, DocsTrash, DocsSearch],
    exports: [DocsAiService, DocsAccessService, DocsSpacesService, DocsPagesService, DocsTemplatesService, DocsChecklistsService, DocsFormsService, DocsPollsService],
})
export class DocsModule { }
