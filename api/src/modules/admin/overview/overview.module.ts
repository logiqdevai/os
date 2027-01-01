import { Module } from '@nestjs/common';
import { OverviewService } from './overview.service';
import { OverviewController } from './overview.controller';
import { OverviewMcp } from './overview.mcp';

@Module({
    controllers: [OverviewController],
    providers: [OverviewService, OverviewMcp],
})
export class OverviewModule { }
