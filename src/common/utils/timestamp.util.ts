import {
  TimestampLocaleEnum,
  TimestampPurposeEnum,
} from '@common/enums/timestamp.enum';

export const TIMESTAMP_LOCALES: Readonly<Record<TimestampLocaleEnum, string>> =
{
  [TimestampLocaleEnum.EN_IN]: 'English (India)',
  [TimestampLocaleEnum.EN_US]: 'English (United States)',
  [TimestampLocaleEnum.EN_GB]: 'English (United Kingdom)',
  [TimestampLocaleEnum.HI_IN]: 'Hindi (India)',
  [TimestampLocaleEnum.FR_FR]: 'French (France)',
  [TimestampLocaleEnum.DE_DE]: 'German (Germany)',
  [TimestampLocaleEnum.JA_JP]: 'Japanese (Japan)',
};

export interface TimestampOptions {
  localType?: TimestampLocaleEnum;
  purpose?: TimestampPurposeEnum;
  timeZone?: string;
  referenceDate?: Date;
}

export const DEFAULT_TIMESTAMP_OPTIONS: Readonly<{
  localType: TimestampLocaleEnum;
  purpose: TimestampPurposeEnum;
}> = {
  localType: TimestampLocaleEnum.EN_IN,
  purpose: TimestampPurposeEnum.ISO_8601,
};

const LOCALE_LOOKUP = new Map<string, TimestampLocaleEnum>(
  Object.values(TimestampLocaleEnum).map((locale) => [
    locale.toLowerCase(),
    locale,
  ]),
);

const PURPOSE_VALUES = new Set<string>(Object.values(TimestampPurposeEnum));

const TIMESTAMP_KEYS = new Set<string>([
  'createdAt',
  'updatedAt',
  'lastLoginAt',
  'deletedAt',
  'expiryDate',
  'timestamp',
]);

const ISO_DATE_STRING_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

const RELATIVE_TIME_UNITS: ReadonlyArray<{
  unit: Intl.RelativeTimeFormatUnit;
  seconds: number;
}> = [
    { unit: 'year', seconds: 31_536_000 },
    { unit: 'month', seconds: 2_592_000 },
    { unit: 'week', seconds: 604_800 },
    { unit: 'day', seconds: 86_400 },
    { unit: 'hour', seconds: 3_600 },
    { unit: 'minute', seconds: 60 },
    { unit: 'second', seconds: 1 },
  ];

const TWELVE_HOUR_LOCALES = new Set<TimestampLocaleEnum>([
  TimestampLocaleEnum.EN_IN,
  TimestampLocaleEnum.EN_US,
  TimestampLocaleEnum.HI_IN,
]);

export function normalizeTimestampLocale(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  const trimmed = value.trim();
  return LOCALE_LOOKUP.get(trimmed.toLowerCase()) ?? trimmed;
}

export function parseTimestampOptionInput(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }

  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return parsed;
    }
    return value;
  } catch {
    return value;
  }
}

export function resolveTimestampOptions(raw?: unknown): {
  localType: TimestampLocaleEnum;
  purpose: TimestampPurposeEnum;
} {
  if (typeof raw !== 'object' || raw === null) {
    return { ...DEFAULT_TIMESTAMP_OPTIONS };
  }

  const candidate = raw as Record<string, unknown>;
  const parsedNested = parseTimestampOptionInput(candidate.timestamp);
  const nested =
    typeof parsedNested === 'object' &&
      parsedNested !== null &&
      !Array.isArray(parsedNested)
      ? (parsedNested as Record<string, unknown>)
      : undefined;

  const normalizedLocale = normalizeTimestampLocale(
    nested?.localType ?? candidate.localType,
  );
  const localType =
    typeof normalizedLocale === 'string' &&
      LOCALE_LOOKUP.has(normalizedLocale.toLowerCase())
      ? (normalizedLocale as TimestampLocaleEnum)
      : DEFAULT_TIMESTAMP_OPTIONS.localType;

  const rawPurpose = nested?.purpose ?? candidate.purpose;
  const normalizedPurpose =
    typeof rawPurpose === 'string'
      ? rawPurpose.trim().toLowerCase()
      : undefined;
  const purpose =
    normalizedPurpose && PURPOSE_VALUES.has(normalizedPurpose)
      ? (normalizedPurpose as TimestampPurposeEnum)
      : DEFAULT_TIMESTAMP_OPTIONS.purpose;

  return { localType, purpose };
}

export function formatTimestamp(
  value: Date | string | number,
  options: TimestampOptions = {},
): Date | string | number {
  const localType = options.localType ?? DEFAULT_TIMESTAMP_OPTIONS.localType;
  const purpose = options.purpose ?? DEFAULT_TIMESTAMP_OPTIONS.purpose;

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  switch (purpose) {
    case TimestampPurposeEnum.ISO_8601:
      return date.toISOString();

    case TimestampPurposeEnum.INVOICE:
      return new Intl.DateTimeFormat(localType, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        ...(options.timeZone ? { timeZone: options.timeZone } : {}),
      }).format(date);

    case TimestampPurposeEnum.HISTORY: {
      const referenceDate = options.referenceDate ?? new Date();
      const diffSeconds = Math.round(
        (date.getTime() - referenceDate.getTime()) / 1000,
      );
      const rtf = new Intl.RelativeTimeFormat(localType, { numeric: 'auto' });

      for (const { unit, seconds } of RELATIVE_TIME_UNITS) {
        if (Math.abs(diffSeconds) >= seconds) {
          return rtf.format(Math.trunc(diffSeconds / seconds), unit);
        }
      }
      return rtf.format(0, 'second');
    }

    case TimestampPurposeEnum.DASHBOARD:
    default: {
      const formatted = new Intl.DateTimeFormat(localType, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: TWELVE_HOUR_LOCALES.has(localType),
        ...(options.timeZone ? { timeZone: options.timeZone } : {}),
      }).format(date);

      return TWELVE_HOUR_LOCALES.has(localType)
        ? formatted.replace(/\b(am|pm)\b/g, (meridiem) =>
          meridiem.toUpperCase(),
        )
        : formatted;
    }
  }
}

export function formatTimestampsInValue<T>(
  value: T,
  options: TimestampOptions = {},
): T {
  return formatRecursively(value, options, new WeakSet<object>()) as T;
}

function formatRecursively(
  value: unknown,
  options: TimestampOptions,
  seen: WeakSet<object>,
  key?: string,
): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === 'string') {
    if (key && TIMESTAMP_KEYS.has(key) && ISO_DATE_STRING_REGEX.test(value)) {
      return formatTimestamp(value, options);
    }
    return value;
  }

  if (typeof value !== 'object') {
    return value;
  }

  if (value instanceof Date) {
    return formatTimestamp(value, options);
  }

  if (
    value instanceof RegExp ||
    value instanceof Map ||
    value instanceof Set ||
    Buffer.isBuffer(value) ||
    isObjectIdLike(value)
  ) {
    return value;
  }

  if (seen.has(value)) {
    return value;
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => formatRecursively(item, options, seen));
  }

  const plainObject = hasToObject(value) ? value.toObject() : value;
  if (
    plainObject === null ||
    typeof plainObject !== 'object' ||
    Array.isArray(plainObject)
  ) {
    return formatRecursively(plainObject, options, seen, key);
  }

  const result: Record<string, unknown> = {};
  for (const [entryKey, entryValue] of Object.entries(plainObject)) {
    result[entryKey] = formatRecursively(entryValue, options, seen, entryKey);
  }
  return result;
}

function isObjectIdLike(value: object): boolean {
  return (
    typeof (value as { toHexString?: unknown }).toHexString === 'function' ||
    (value as { _bsontype?: unknown })._bsontype === 'ObjectId'
  );
}

function hasToObject(value: object): value is { toObject: () => unknown } {
  return typeof (value as { toObject?: unknown }).toObject === 'function';
}
