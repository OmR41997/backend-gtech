import { Schema } from 'mongoose';
import { slugify } from './trim.util';

export interface SlugHookOptions {
  targetField?: string;
  maxLength?: number;
}

function deriveSlug(value: unknown, maxLength?: number): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  return slugify(trimmed, maxLength);
}

/**
 * Attaches Mongoose schema-level hooks so `slug` (or `targetField`) is always
 * generated and updated from `sourceField` before validation or persistence.
 */
export function applySlugHook(
  schema: Schema,
  sourceField: string,
  options?: SlugHookOptions,
): void {
  const targetField = options?.targetField ?? 'slug';
  const maxLength = options?.maxLength;

  // Covers doc.save() and Model.create() before Mongoose validates required fields.
  schema.pre('validate', function () {
    const nextSlug = deriveSlug(this.get(sourceField), maxLength);
    if (
      nextSlug &&
      (this.isNew ||
        this.isModified(sourceField) ||
        this.isModified(targetField) ||
        !this.get(targetField))
    ) {
      this.set(targetField, nextSlug);
    }
  });

  // Covers Model.insertMany().
  schema.pre('insertMany', function (docs: unknown) {
    if (!Array.isArray(docs)) {
      return;
    }
    for (const doc of docs) {
      if (doc && typeof doc === 'object') {
        const record = doc as Record<string, unknown>;
        const nextSlug = deriveSlug(record[sourceField], maxLength);
        if (nextSlug) {
          record[targetField] = nextSlug;
        }
      }
    }
  });

  // Covers findByIdAndUpdate, findOneAndUpdate, updateOne, and updateMany.
  schema.pre(['findOneAndUpdate', 'updateOne', 'updateMany'], function () {
    const rawUpdate = this.getUpdate();
    if (!rawUpdate || Array.isArray(rawUpdate)) {
      return;
    }

    const update = rawUpdate as Record<string, unknown>;
    const setObj =
      update.$set && typeof update.$set === 'object'
        ? (update.$set as Record<string, unknown>)
        : undefined;

    const nextSlug =
      deriveSlug(setObj?.[sourceField], maxLength) ??
      deriveSlug(update[sourceField], maxLength);

    if (nextSlug) {
      if (targetField in update) {
        delete update[targetField];
      }
      update.$set = { ...setObj, [targetField]: nextSlug };
      return;
    }

    // Prevent manual slug overrides when sourceField is not being updated.
    if (setObj && targetField in setObj) {
      delete setObj[targetField];
      if (Object.keys(setObj).length === 0) {
        delete update.$set;
      }
    }
    if (targetField in update) {
      delete update[targetField];
    }
  });
}
