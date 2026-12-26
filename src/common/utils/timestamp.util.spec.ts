import { Types } from 'mongoose';
import {
  TimestampLocaleEnum,
  TimestampPurposeEnum,
} from '@common/enums/timestamp.enum';
import {
  formatTimestamp,
  formatTimestampsInValue,
  normalizeTimestampLocale,
  resolveTimestampOptions,
} from './timestamp.util';

describe('timestamp.util', () => {
  const sampleDate = new Date('2026-12-25T10:30:00.000Z');

  it('normalizes locale identifiers case-insensitively', () => {
    expect(normalizeTimestampLocale('en-in')).toBe(TimestampLocaleEnum.EN_IN);
    expect(normalizeTimestampLocale(' HI-in ')).toBe(TimestampLocaleEnum.HI_IN);
    expect(normalizeTimestampLocale('ja-jp')).toBe(TimestampLocaleEnum.JA_JP);
    expect(normalizeTimestampLocale('unknown')).toBe('unknown');
  });

  it('falls back to en-IN and iso-8601 for missing or invalid options', () => {
    expect(resolveTimestampOptions()).toEqual({
      localType: TimestampLocaleEnum.EN_IN,
      purpose: TimestampPurposeEnum.ISO_8601,
    });
    expect(
      resolveTimestampOptions({ localType: 'invalid', purpose: 'nope' }),
    ).toEqual({
      localType: TimestampLocaleEnum.EN_IN,
      purpose: TimestampPurposeEnum.ISO_8601,
    });
    expect(
      resolveTimestampOptions({ localType: 'de-de', purpose: 'Invoice' }),
    ).toEqual({
      localType: TimestampLocaleEnum.DE_DE,
      purpose: TimestampPurposeEnum.INVOICE,
    });
    expect(
      resolveTimestampOptions({
        timestamp: { localType: 'ja-jp', purpose: 'iso-8601' },
      }),
    ).toEqual({
      localType: TimestampLocaleEnum.JA_JP,
      purpose: TimestampPurposeEnum.ISO_8601,
    });
    expect(
      resolveTimestampOptions({
        timestamp: '{"localType":"fr-fr","purpose":"invoice"}',
      }),
    ).toEqual({
      localType: TimestampLocaleEnum.FR_FR,
      purpose: TimestampPurposeEnum.INVOICE,
    });
  });

  it('formats dashboard, invoice, history, and iso-8601 purposes', () => {
    expect(
      formatTimestamp(sampleDate, {
        localType: TimestampLocaleEnum.EN_IN,
        purpose: TimestampPurposeEnum.DASHBOARD,
        timeZone: 'UTC',
      }),
    ).toBe('25 Dec 2026, 10:30 AM');

    expect(
      formatTimestamp(sampleDate, {
        localType: TimestampLocaleEnum.EN_IN,
        purpose: TimestampPurposeEnum.INVOICE,
        timeZone: 'UTC',
      }),
    ).toBe('25/12/2026');

    expect(
      formatTimestamp(sampleDate, {
        localType: TimestampLocaleEnum.EN_US,
        purpose: TimestampPurposeEnum.INVOICE,
        timeZone: 'UTC',
      }),
    ).toBe('12/25/2026');

    expect(
      formatTimestamp(sampleDate, {
        localType: TimestampLocaleEnum.DE_DE,
        purpose: TimestampPurposeEnum.INVOICE,
        timeZone: 'UTC',
      }),
    ).toBe('25.12.2026');

    expect(
      formatTimestamp(sampleDate, {
        localType: TimestampLocaleEnum.JA_JP,
        purpose: TimestampPurposeEnum.INVOICE,
        timeZone: 'UTC',
      }),
    ).toBe('2026/12/25');

    expect(
      formatTimestamp(sampleDate, {
        localType: TimestampLocaleEnum.EN_IN,
        purpose: TimestampPurposeEnum.ISO_8601,
      }),
    ).toBe('2026-12-25T10:30:00.000Z');

    expect(
      formatTimestamp(sampleDate, {
        localType: TimestampLocaleEnum.EN_IN,
        purpose: TimestampPurposeEnum.HISTORY,
        referenceDate: new Date('2026-12-25T10:35:00.000Z'),
      }),
    ).toBe('5 minutes ago');
  });

  it('recursively formats dates and ISO timestamp fields while preserving ObjectIds', () => {
    const objectId = new Types.ObjectId();
    const doc = {
      toObject: () => ({
        _id: objectId,
        email: 'user@example.com',
        createdAt: sampleDate,
        updatedAt: '2026-12-25T10:30:00.000Z',
        nested: {
          lastLoginAt: sampleDate,
        },
      }),
    };

    const formatted = formatTimestampsInValue(doc, {
      localType: TimestampLocaleEnum.EN_IN,
      purpose: TimestampPurposeEnum.INVOICE,
      timeZone: 'UTC',
    }) as Record<string, any>;

    expect(formatted._id).toBe(objectId);
    expect(formatted.email).toBe('user@example.com');
    expect(formatted.createdAt).toBe('25/12/2026');
    expect(formatted.updatedAt).toBe('25/12/2026');
    expect(formatted.nested.lastLoginAt).toBe('25/12/2026');
  });

  it('formats Date values as ISO 8601 strings when purpose is iso-8601', () => {
    const payload = { createdAt: sampleDate };
    expect(
      formatTimestampsInValue(payload, {
        purpose: TimestampPurposeEnum.ISO_8601,
      }),
    ).toEqual({ createdAt: '2026-12-25T10:30:00.000Z' });
  });
});
