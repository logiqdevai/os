import { BadRequestException, PipeTransform } from '@nestjs/common';
import { SETTING_KINDS, SettingKind } from '../dto/setting.dto';

export class SettingKindPipe implements PipeTransform<string, SettingKind> {
    transform(value: string): SettingKind {
        if (!(SETTING_KINDS as readonly string[]).includes(value)) throw new BadRequestException({ message: `Unknown settings list ${value}`, code: 'invalid_kind' });
        return value as SettingKind;
    }
}
