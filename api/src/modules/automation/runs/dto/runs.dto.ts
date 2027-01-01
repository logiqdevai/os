import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, Min } from 'class-validator';

export class RetryRunDto {
    @ApiPropertyOptional({ minimum: 0, description: 'Step index to replay from. Steps at or after this index run again even if they succeeded. Omit to rerun only the steps that did not succeed.' })
    @IsOptional() @IsInt() @Min(0)
    from_step?: number;
}
