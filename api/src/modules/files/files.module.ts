import { Module } from '@nestjs/common';
import { StorageModule } from '@/shared/services/storage/storage.module';
import { DocumentsController } from './controllers/documents.controller';
import { FoldersController } from './controllers/folders.controller';
import { SharesController } from './controllers/shares.controller';
import { ApprovalsController } from './controllers/approvals.controller';
import { RetentionController } from './controllers/retention.controller';
import { VaultController } from './controllers/vault.controller';
import { FileSettingsController } from './controllers/settings.controller';
import { PublicFilesController } from './controllers/public-files.controller';
import { FileTemplatesController } from './controllers/templates.controller';
import { FileTemplatesService } from './services/file-templates.service';
import { DocumentsService } from './services/documents.service';
import { FoldersService } from './services/folders.service';
import { SharesService } from './services/shares.service';
import { ApprovalsService } from './services/approvals.service';
import { RetentionService } from './services/retention.service';
import { VaultService } from './services/vault.service';
import { GeneratedDocumentsService } from './services/generated-documents.service';
import { FileSettingsService } from './services/file-settings.service';
import { FilesMcp } from './files.mcp';
import { FilesStarterData } from './files.starter-data';
import { FilesActivityUndo } from './files.activity-undo';
import { FilesTrash } from './files.trash';
import { FilesSearch } from './files.search';
import { FilesJobs } from './files.jobs';

/**
 * 17 Documents & File Management + credential vault.
 * Other modules import FilesModule and call `DocumentsService.upload()` / `attachToEntity()` to store files.
 * Bytes go through the shared StorageModule (`shared/services/storage`), re-exported here for the modules that also store raw objects.
 */
@Module({
    imports: [StorageModule],
    controllers: [PublicFilesController, DocumentsController, FoldersController, SharesController, ApprovalsController, RetentionController, VaultController, FileSettingsController, FileTemplatesController],
    providers: [FileSettingsService, DocumentsService, FoldersService, SharesService, ApprovalsService, RetentionService, VaultService, FileTemplatesService, GeneratedDocumentsService, FilesMcp, FilesStarterData, FilesActivityUndo, FilesTrash, FilesSearch, FilesJobs],
    exports: [DocumentsService, FoldersService, GeneratedDocumentsService, StorageModule],
})
export class FilesModule { }
