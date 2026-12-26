
import { Types } from 'mongoose';

export function getChangedFields<TExisting extends object, TUpdate extends object>(
    existing: TExisting,
    updates: Partial<TUpdate>,
): Partial<TUpdate> {
    const changedFields: Partial<TUpdate> = {};

    for (const [key, newValue] of Object.entries(updates)) {
        if (newValue === undefined) continue;

        const currentValue = (existing as Record<string, unknown>)[key];

        if (isEqual(currentValue, newValue)) continue;

        (changedFields as Record<string, unknown>)[key] = newValue;
    }

    return changedFields;
}

function isEqual(a: unknown, b: unknown): boolean {
    if (a === b) return true;

    // ObjectId vs string comparison
    if (a instanceof Types.ObjectId) {
        return a.toString() === b?.toString();
    }

    if (b instanceof Types.ObjectId) {
        return b.toString() === a?.toString();
    }

    // Date comparison
    if (a instanceof Date && b instanceof Date) {
        return a.getTime() === b.getTime();
    }

    if (a == null || b == null || typeof a !== typeof b) {
        return false;
    }

    if (Array.isArray(a) && Array.isArray(b)) {
        return (
            a.length === b.length &&
            a.every((value, index) => isEqual(value, b[index]))
        );
    }

    if (
        typeof a === 'object' &&
        typeof b === 'object'
    ) {
        const keysA = Object.keys(a);
        const keysB = Object.keys(b);

        return (
            keysA.length === keysB.length &&
            keysA.every(
                key =>
                    Object.prototype.hasOwnProperty.call(b, key) &&
                    isEqual(
                        (a as Record<string, unknown>)[key],
                        (b as Record<string, unknown>)[key],
                    ),
            )
        );
    }

    return false;
}
