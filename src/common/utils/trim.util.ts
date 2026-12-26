import { SKIP_TRIM_FIELDS } from '@common/constants/trim.constant';

export function normalizeFieldKey(key: string): string {
  return key.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

export function shouldSkipTrim(key: string): boolean {
  return SKIP_TRIM_FIELDS.has(normalizeFieldKey(key));
}

export function trimValue(value: unknown, key?: string): unknown {
  if (key && shouldSkipTrim(key)) {
    return value;
  }

  if (typeof value === 'string') {
    return value.trim();
  }

  if (value === null || typeof value !== 'object') {
    return value;
  }

  if (
    value instanceof Date ||
    (typeof Buffer !== 'undefined' && Buffer.isBuffer(value))
  ) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => trimValue(item));
  }

  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value).map(([entryKey, entryVal]) => [
      entryKey,
      trimValue(entryVal, entryKey),
    ]),
  );
}

/**
 * Class-transformer helper: trims string values and leaves other values intact.
 */
export function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

/**
 * Class-transformer helper: trims and lowercases string values.
 */
export function trimLowercase({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim().toLowerCase() : value;
}

/**
 * Class-transformer helper: trims and uppercases string values.
 */
export function trimUppercase({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim().toUpperCase() : value;
}

/**
 * Class-transformer helper: trims string values and collapses internal whitespace.
 */
export function trimCollapseSpaces({ value }: { value: unknown }): unknown {
  return typeof value === 'string'
    ? value.trim().replace(/\s+/g, ' ')
    : value;
}

/**
 * Class-transformer helper: trims string values and converts empty strings to undefined.
 */
export function trimOptional({ value }: { value: unknown }): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

/**
 * Class-transformer helper: strictly parses 'true'/'false' strings to booleans
 * and leaves invalid values untouched so @IsBoolean() rejects them.
 */
export function toBoolean({ value }: { value: unknown }): unknown {
  if (typeof value !== 'string') return value;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  return value;
}

/**
 * Class-transformer helper: trims and lowercases string entries in an array.
 */
export function toLowercaseArray({ value }: { value: unknown }): unknown {
  return Array.isArray(value)
    ? value.map((item) =>
        typeof item === 'string' ? item.trim().toLowerCase() : item,
      )
    : value;
}

/**
 * Class-transformer helper: trims contact values and lowercases email contacts.
 */
export function normalizeContactValue({
  value,
  obj,
}: {
  value: unknown;
  obj?: { contactType?: string };
}): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return obj?.contactType?.toString().trim().toLowerCase() === 'email'
    ? trimmed.toLowerCase()
    : trimmed;
}

/**
 * Generates an uppercase code slug from a human-readable name (e.g. "Acme Corp" -> "ACME_CORP").
 */
export function slugifyCode(name: string, maxLength = 32): string {
  const slug = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLength);
  return slug || 'ORG';
}

/**
 * Generates a lowercase hyphenated URL slug from a name (e.g. "Acme Corp Pvt. Ltd." -> "acme-corp-pvt-ltd").
 */
export function slugify(value: string, maxLength = 80): string {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '');
  return slug || 'item';
}

/**
 * Formats a code/slug into a readable title (e.g. "sub-vendor" -> "Sub Vendor").
 */
export function formatCodeAsName(code: string): string {
  return code
    .trim()
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Escapes special RegExp characters for safe MongoDB regex queries.
 */
export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
