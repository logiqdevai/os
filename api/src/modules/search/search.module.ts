import { Module } from '@nestjs/common';
import { SearchController } from './search.controller';
import { SearchMcp } from './search.mcp';

/** Global search (app bar, `GET /search`, MCP `platform_search_find`). Record types are registered by each feature module (`<feature>.search.ts`). */
@Module({
    controllers: [SearchController],
    providers: [SearchMcp],
})
export class SearchModule { }
