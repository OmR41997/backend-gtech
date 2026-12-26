import { ORDER } from '@common/enums/order.enum';
import {
  TimestampLocaleEnum,
  TimestampPurposeEnum,
} from '@common/enums/timestamp.enum';
import {
  DEFAULT_TIMESTAMP_OPTIONS,
  normalizeTimestampLocale,
  parseTimestampOptionInput,
} from '@common/utils/timestamp.util';
import { trimLowercase } from '@common/utils/trim.util';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { plainToInstance, Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class TimestampOptionsDto {
  @ApiPropertyOptional({
    description: 'Locale identifier used to format timestamps',
    enum: TimestampLocaleEnum,
    default: DEFAULT_TIMESTAMP_OPTIONS.localType,
    example: DEFAULT_TIMESTAMP_OPTIONS.localType,
  })
  @IsOptional()
  @Transform(({ value }) => normalizeTimestampLocale(value))
  @IsEnum(TimestampLocaleEnum)
  localType?: TimestampLocaleEnum = DEFAULT_TIMESTAMP_OPTIONS.localType;

  @ApiPropertyOptional({
    description:
      'Timestamp format purpose: dashboard (25 Dec 2026, 10:30 AM), invoice (25/12/2026), history (relative time), iso-8601 (2026-12-25T10:30:00.000Z)',
    enum: TimestampPurposeEnum,
    default: DEFAULT_TIMESTAMP_OPTIONS.purpose,
    example: DEFAULT_TIMESTAMP_OPTIONS.purpose,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(TimestampPurposeEnum)
  purpose?: TimestampPurposeEnum = DEFAULT_TIMESTAMP_OPTIONS.purpose;
}

export class BaseFilterDto {
  @ApiPropertyOptional({
    description: 'Page number (1-indexed)',
    example: 1,
    default: 1,
    minimum: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({
    description: 'Items per page',
    example: 10,
    default: 10,
    minimum: 1,
    maximum: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 10;

  @ApiPropertyOptional({
    description: 'Sort order (asc or desc)',
    enum: ORDER,
    default: ORDER.DESC,
    example: ORDER.DESC,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(ORDER)
  orderBy?: ORDER = ORDER.DESC;

  @ApiPropertyOptional({
    description:
      'Timestamp formatting options as a single JSON object (e.g. {"localType":"en-IN","purpose":"dashboard"}) or nested query (timestamp[localType]=en-IN&timestamp[purpose]=dashboard)',
    type: String,
    example: JSON.stringify(DEFAULT_TIMESTAMP_OPTIONS),
  })
  @IsOptional()
  @Transform(({ obj, key }) => {
    const rawValue =
      obj && typeof obj === 'object'
        ? (obj as Record<string, unknown>)[key]
        : undefined;
    const parsed = parseTimestampOptionInput(rawValue);
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return plainToInstance(TimestampOptionsDto, parsed);
    }
    return parsed;
  })
  @ValidateNested()
  timestamp?: TimestampOptionsDto;
}
