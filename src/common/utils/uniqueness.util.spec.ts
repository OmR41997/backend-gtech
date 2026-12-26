import { ConflictException } from '@nestjs/common';
import { decryptSensitiveValue, encryptSensitiveValue } from './crypto.util';
import { slugify } from './trim.util';
import {
  assertUniqueAddresses,
  assertUniqueBankAccounts,
  assertUniqueContacts,
  assertUniqueDocuments,
} from './uniqueness.util';

describe('uniqueness.util & crypto decrypt & slugify', () => {
  const mockFindOne = (result: unknown) => ({
    lean: jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue(result),
    }),
  });

  const mockFind = (results: unknown[]) => ({
    lean: jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue(results),
    }),
  });

  it('encrypts and decrypts bank account numbers accurately', () => {
    const encrypted = encryptSensitiveValue('123456789012');
    expect(encrypted).not.toContain('123456789012');
    expect(decryptSensitiveValue(encrypted)).toBe('123456789012');
  });

  it('slugifies organization and role names', () => {
    expect(slugify('  Acme Corp Pvt. Ltd.  ')).toBe('acme-corp-pvt-ltd');
    expect(slugify('Sub Vendor')).toBe('sub-vendor');
  });

  it('throws ConflictException when contact (contactType, value) already exists or repeats', async () => {
    await expect(
      assertUniqueContacts({ findOne: jest.fn() } as any, [
        { contactType: 'phone', value: '+919876543210' },
        { contactType: 'PHONE', value: ' +919876543210 ' },
      ]),
    ).rejects.toBeInstanceOf(ConflictException);

    await expect(
      assertUniqueContacts(
        {
          findOne: jest
            .fn()
            .mockReturnValue(
              mockFindOne({ contactType: 'phone', value: '+919876543210' }),
            ),
        } as any,
        [{ contactType: 'phone', value: '+919876543210' }],
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('throws ConflictException when address (partyId, latitude, longitude) repeats, and ignores missing coords', async () => {
    const model = { findOne: jest.fn() };
    await expect(
      assertUniqueAddresses(model as any, [{}, { latitude: 12.97 }], 'party-1'),
    ).resolves.toBeUndefined();
    expect(model.findOne).not.toHaveBeenCalled();

    // New party (no partyId yet) skips DB lookup when coords are unique in request
    await expect(
      assertUniqueAddresses(model as any, [
        { latitude: 12.9716, longitude: 77.5946 },
      ]),
    ).resolves.toBeUndefined();
    expect(model.findOne).not.toHaveBeenCalled();

    await expect(
      assertUniqueAddresses(model as any, [
        { latitude: 12.9716, longitude: 77.5946 },
        { latitude: 12.9716, longitude: 77.5946 },
      ]),
    ).rejects.toBeInstanceOf(ConflictException);

    const findOne = jest
      .fn()
      .mockReturnValue(
        mockFindOne({ latitude: 12.9716, longitude: 77.5946 }),
      );
    await expect(
      assertUniqueAddresses(
        { findOne } as any,
        [{ latitude: 12.9716, longitude: 77.5946 }],
        'party-1',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(findOne).toHaveBeenCalledWith(
      {
        partyId: 'party-1',
        $or: [{ latitude: 12.9716, longitude: 77.5946 }],
      },
      null,
      undefined,
    );
  });

  it('decrypts accountNumberEncrypted and throws ConflictException when bank account repeats', async () => {
    const encryptedExisting = encryptSensitiveValue('123456789012');

    await expect(
      assertUniqueBankAccounts(
        {
          find: jest.fn().mockReturnValue(
            mockFind([
              {
                accountNumberEncrypted: encryptedExisting,
                accountNumberLast4: '9012',
              },
            ]),
          ),
        } as any,
        [{ accountNumber: '123456789012' }],
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    await expect(
      assertUniqueBankAccounts(
        {
          find: jest.fn().mockReturnValue(
            mockFind([
              {
                accountNumberEncrypted: encryptedExisting,
                accountNumberLast4: '9012',
              },
            ]),
          ),
        } as any,
        [{ accountNumber: '999999999012' }],
      ),
    ).resolves.toBeUndefined();
  });

  it('throws ConflictException when doc (documentType, documentNumber) already exists or repeats', async () => {
    await expect(
      assertUniqueDocuments({ findOne: jest.fn() } as any, [
        { documentType: 'pan_card', documentNumber: 'ABCDE1234F' },
        { documentType: 'PAN_CARD', documentNumber: 'abcde1234f' },
      ]),
    ).rejects.toBeInstanceOf(ConflictException);

    await expect(
      assertUniqueDocuments(
        {
          findOne: jest
            .fn()
            .mockReturnValue(
              mockFindOne({
                documentType: 'pan_card',
                documentNumber: 'ABCDE1234F',
              }),
            ),
        } as any,
        [{ documentType: 'pan_card', documentNumber: 'ABCDE1234F' }],
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
