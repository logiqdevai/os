import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ANY_PEOPLE_KEY, P } from '../common/people.utils';
import { UpdateHrSettingsDto } from './dto/hr-settings.dto';
import { HrSettingsService } from './hr-settings.service';

@ApiTags('People · Settings')
@ApiBearerAuth()
@Controller('people/settings')
@UseGuards(JwtGuard, PermissionsGuard)
export class HrSettingsController {
    constructor(private readonly settings: HrSettingsService) { }

    @Get()
    @RequireAnyPermission(...ANY_PEOPLE_KEY)
    @ApiOperation({
        summary: 'Get HR settings',
        description: 'Returns the organization\'s People settings: default schedule and weekly hours, leave approval strategy, clock-in rules, overtime and lateness thresholds, capacity thresholds, self-service and directory fields, and notification preferences. The settings are created with defaults the first time they are read. `options` lists the allowed self-service fields, the allowed directory fields and the active branches, for building a settings form. Available to anyone with any People permission.',
    })
    get(@CurrentOrg() ctx: OrgContext) {
        return this.settings.get(ctx);
    }

    @ApiOperation({
        summary: 'Update HR settings',
        description: [
            'Updates the organization\'s People settings; omitted fields stay unchanged. Unknown names in `self_service_editable_fields` and `directory_visible_fields` are silently dropped.',
            '',
            '`default_schedule` is normalized: one entry per weekday, hours computed from start, end and break when not given, days with 0 hours removed. When it is sent without `default_weekly_hours`, the weekly hours become the schedule total. Changes apply to future calculations (leave days, lateness, overtime, capacity); existing records are not recalculated.',
            '',
            'Records an audit event with the old and new values and publishes `employees.settings.updated`. Returns the stored settings.',
        ].join('\n'),
    })
    @Put()
    @RequirePermission(P.settings)
    update(@CurrentOrg() ctx: OrgContext, @Body() dto: UpdateHrSettingsDto) {
        return this.settings.update(ctx, dto);
    }
}
