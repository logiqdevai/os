import { Module } from '@nestjs/common';
import { ApiReferenceController } from './api-reference.controller';
import { ApiReferenceService } from './api-reference.service';

/** The public API reference: the committed OpenAPI document as pages, Markdown and llms.txt (web app: /api-reference). */
@Module({
    controllers: [ApiReferenceController],
    providers: [ApiReferenceService],
})
export class ApiReferenceModule { }
