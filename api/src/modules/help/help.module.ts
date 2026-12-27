import { Module } from '@nestjs/common';
import { HelpController } from './help.controller';
import { HelpService } from './help.service';
import { HelpMcp } from './help.mcp';

/** The Guide (21): product documentation from src/assets/help, its public API, MCP tools and agent formats. */
@Module({
    controllers: [HelpController],
    providers: [HelpService, HelpMcp],
    exports: [HelpService],
})
export class HelpModule { }
