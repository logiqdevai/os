import { Module } from '@nestjs/common';
import { ComposioClient } from './composio.client';

/** Composio integration broker (COMPOSIO_API_KEY): OAuth + provider REST proxy for calendar sync (19 §7). */
@Module({
    providers: [ComposioClient],
    exports: [ComposioClient],
})
export class ComposioModule { }
