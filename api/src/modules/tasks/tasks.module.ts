import { Module } from '@nestjs/common';
import { AiIntegrationModule } from '@/integrations/ai/ai.module';
import { FilesModule } from '@/modules/files/files.module';
import { AutomationModule } from '@/modules/automation/automation.module';
import { TasksController } from './controllers/tasks.controller';
import { ReleasesController } from './controllers/releases.controller';
import { TasksService } from './services/tasks.service';
import { TaskDetailsService } from './services/task-details.service';
import { TaskRecurrenceService } from './services/task-recurrence.service';
import { TaskConfigService } from './services/task-config.service';
import { CyclesService } from './services/cycles.service';
import { ReleasesService } from './services/releases.service';
import { TasksMcp } from './tasks.mcp';
import { TaskReportsController } from './controllers/task-reports.controller';
import { TaskReportsService } from './services/task-reports.service';
import { ReleaseNotesController } from './controllers/release-notes.controller';
import { ReleaseNotesService } from './services/release-notes.service';
import { TasksStarterData } from './tasks.starter-data';
import { TasksActivityUndo } from './tasks.activity-undo';
import { TasksTrash } from './tasks.trash';
import { TasksSearch } from './tasks.search';
import { TaskConfigController } from './controllers/task-config.controller';
import { CyclesController } from './controllers/cycles.controller';

/**
 * 06 Task Management. Other modules import this module and use `TasksService.lookup / assertAccess / scopeWhere / create`.
 */
@Module({
    imports: [AiIntegrationModule, FilesModule, AutomationModule],
    controllers: [TaskConfigController, CyclesController, ReleasesController, ReleaseNotesController, TaskReportsController, TasksController],
    providers: [TasksService, TaskDetailsService, TaskConfigService, CyclesService, ReleasesService, TaskReportsService, ReleaseNotesService, TaskRecurrenceService, TasksMcp, TasksStarterData, TasksActivityUndo, TasksTrash, TasksSearch],
    exports: [TasksService, TaskDetailsService, TaskConfigService],
})
export class TasksModule { }
