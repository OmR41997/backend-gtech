import { ConflictException } from '@nestjs/common';
import type { ClientSession, Model, Types } from 'mongoose';
import { decryptSensitiveValue, extractLast4 } from './crypto.util';
import { AddressUniqueInput, BankAccountUniqueInput, ContactUniqueInput, DocUniqueInput } from '@common/interfaces/uniqueness.interface';

function sessionOpts(session?: ClientSession) {
  return session ? { session } : undefined;
}

export async function assertUniqueContacts(
  contactModel: Model<any>,
  contacts: ContactUniqueInput[],
  session?: ClientSession,
): Promise<void> {
  if (!contacts.length) return;

  const seen = new Set<string>();
  const normalizedPairs: ContactUniqueInput[] = [];

  for (const contact of contacts) {
    const contactType = contact.contactType.trim().toLowerCase();
    const value = contact.value.trim();
    const key = `${contactType}::${value}`;
    if (seen.has(key)) {
      throw new ConflictException(
        `Duplicate contact in request: (${contactType}, ${value}).`,
      );
    }
    seen.add(key);
    normalizedPairs.push({ contactType, value });
  }

  const existing = await contactModel
    .findOne({ $or: normalizedPairs }, null, sessionOpts(session))
    .lean<{ contactType: string; value: string }>()
    .exec();

  if (existing) {
    throw new ConflictException(
      `A contact with type ${existing.contactType} and value ${existing.value} already exists.`,
    );
  }
}

export async function assertUniqueAddresses(
  addressModel: Model<any>,
  addresses: AddressUniqueInput[],
  partyId?: Types.ObjectId | string,
  session?: ClientSession,
): Promise<void> {
  const coordPairs = addresses.filter(
    (address): address is { latitude: number; longitude: number } =>
      address.latitude !== undefined && address.longitude !== undefined,
  );
  if (!coordPairs.length) return;

  const seen = new Set<string>();
  for (const pair of coordPairs) {
    const key = `${pair.latitude}::${pair.longitude}`;
    if (seen.has(key)) {
      throw new ConflictException(
        `Duplicate address coordinates in request: (${pair.latitude}, ${pair.longitude}).`,
      );
    }
    seen.add(key);
  }

  if (!partyId) {
    return;
  }

  const existing = await addressModel
    .findOne(
      {
        partyId,
        $or: coordPairs.map((pair) => ({
          latitude: pair.latitude,
          longitude: pair.longitude,
        })),
      },
      null,
      sessionOpts(session),
    )
    .lean<{ latitude: number; longitude: number }>()
    .exec();

  if (existing) {
    throw new ConflictException(
      `An address with latitude ${existing.latitude} and longitude ${existing.longitude} already exists for this party.`,
    );
  }
}

export async function assertUniqueBankAccounts(
  bankAccountModel: Model<any>,
  bankAccounts: BankAccountUniqueInput[],
  session?: ClientSession,
): Promise<void> {
  if (!bankAccounts.length) return;

  const seenNumbers = new Set<string>();
  const last4Set = new Set<string>();

  for (const bank of bankAccounts) {
    const accountNumber = bank.accountNumber.trim();
    if (seenNumbers.has(accountNumber)) {
      throw new ConflictException(
        `Duplicate bank account number in request (ending in ${extractLast4(accountNumber)}).`,
      );
    }
    seenNumbers.add(accountNumber);
    last4Set.add(extractLast4(accountNumber));
  }

  const candidates = await bankAccountModel
    .find(
      { accountNumberLast4: { $in: [...last4Set] } },
      { accountNumberEncrypted: 1, accountNumberLast4: 1 },
      sessionOpts(session),
    )
    .lean<Array<{ accountNumberEncrypted: string; accountNumberLast4: string }>>()
    .exec();

  for (const candidate of candidates) {
    if (!candidate.accountNumberEncrypted) continue;
    let decrypted: string;
    try {
      decrypted = decryptSensitiveValue(candidate.accountNumberEncrypted).trim();
    } catch {
      continue;
    }

    if (seenNumbers.has(decrypted)) {
      throw new ConflictException(
        `A bank account with account number ending in ${candidate.accountNumberLast4} already exists.`,
      );
    }
  }
}

export async function assertUniqueDocuments(
  docModel: Model<any>,
  documents: DocUniqueInput[],
  session?: ClientSession,
): Promise<void> {
  if (!documents.length) return;

  const seen = new Set<string>();
  const normalizedPairs: DocUniqueInput[] = [];

  for (const doc of documents) {
    const documentType = doc.documentType.trim().toLowerCase();
    const documentNumber = doc.documentNumber.trim().toUpperCase();
    const key = `${documentType}::${documentNumber}`;
    if (seen.has(key)) {
      throw new ConflictException(
        `Duplicate document in request: (${documentType}, ${documentNumber}).`,
      );
    }
    seen.add(key);
    normalizedPairs.push({ documentType, documentNumber });
  }

  const existing = await docModel
    .findOne({ $or: normalizedPairs }, null, sessionOpts(session))
    .lean<{ documentType: string; documentNumber: string }>()
    .exec();

  if (existing) {
    throw new ConflictException(
      `A document with type ${existing.documentType} and number ${existing.documentNumber} already exists.`,
    );
  }
}

export function isDuplicateKeyError(error: unknown): boolean {
  return (error as { code?: number } | null)?.code === 11000;
}

export function formatDuplicateKeyMessage(
  error: unknown,
  fallback = 'A record with the provided unique identifier already exists.',
): string {
  const keyPattern = (error as { keyPattern?: Record<string, unknown> } | null)
    ?.keyPattern;
  const fields = keyPattern ? Object.keys(keyPattern) : [];
  if (fields.length > 0) {
    return `A record with the same ${fields.join(' and ')} already exists.`;
  }
  return fallback;
}
