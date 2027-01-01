import { Module } from '@nestjs/common';
import { AuditLogController } from './audit-log.controller';
import { AuditLogService } from './audit-log.service';
import { AuditLogMcp } from './audit-log.mcp';

@Module({
    controllers: [AuditLogController],
    providers: [AuditLogService, AuditLogMcp],
})
export class AuditLogModule { }
