import { Module } from '@nestjs/common';
import { TrashController } from './trash.controller';
import { TrashBootstrap } from './trash.bootstrap';

/** REST + MCP adapters of the shared trash. TrashService and TrashRegistry live in PlatformModule (global). */
@Module({
    controllers: [TrashController],
    providers: [TrashBootstrap],
})
export class TrashModule { }
