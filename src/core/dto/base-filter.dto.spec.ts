import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  TimestampLocaleEnum,
  TimestampPurposeEnum,
} from '@common/enums/timestamp.enum';
import { BaseFilterDto, TimestampOptionsDto } from './base-filter.dto';

describe('BaseFilterDto', () => {
  it('accepts timestamp as a JSON string query param', async () => {
    const dto = plainToInstance(BaseFilterDto, {
      page: '1',
      limit: '10',
      timestamp: '{"localType":"en-in","purpose":"Invoice"}',
    });

    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });

    expect(errors).toHaveLength(0);
    expect(dto.timestamp).toBeInstanceOf(TimestampOptionsDto);
    expect(dto.timestamp).toEqual({
      localType: TimestampLocaleEnum.EN_IN,
      purpose: TimestampPurposeEnum.INVOICE,
    });
  });

  it('accepts timestamp as a nested query object', async () => {
    const dto = plainToInstance(BaseFilterDto, {
      timestamp: { localType: 'ja-jp', purpose: 'dashboard' },
    });

    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });

    expect(errors).toHaveLength(0);
    expect(dto.timestamp).toBeInstanceOf(TimestampOptionsDto);
    expect(dto.timestamp).toEqual({
      localType: TimestampLocaleEnum.JA_JP,
      purpose: TimestampPurposeEnum.DASHBOARD,
    });
  });

  it('rejects invalid timestamp fields', async () => {
    const dto = plainToInstance(BaseFilterDto, {
      timestamp: '{"localType":"xx-YY","purpose":"invalid"}',
    });

    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });

    expect(errors.length).toBeGreaterThan(0);
  });
});
