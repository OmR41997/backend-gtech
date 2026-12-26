import { OrganizationSchema } from '../../organizations/schemas/organization.schema';
import { RoleSchema } from '../../roles/schemas/role.schema';
import { UserSchema } from '../../users/schemas/user.schema';
import { AddressSchema } from './address.schema';
import { BankAccountSchema } from './bank-account.schema';
import { ContactSchema } from './contact.schema';
import { DocSchema } from './doc.schema';
import { PartySchema } from './party.schema';

describe('party relation schemas', () => {
  it('stores child-to-party links as required ObjectId references', () => {
    for (const partyId of [
      AddressSchema.path('partyId'),
      BankAccountSchema.path('partyId'),
      ContactSchema.path('partyId'),
      DocSchema.path('partyId'),
    ]) {
      expect(partyId?.instance).toBe('ObjectId');
      expect(partyId?.options.ref).toBe('Party');
      expect(partyId?.isRequired).toBe(true);
    }
  });

  it('keeps the inverse relation on the child instead of duplicating child ids', () => {
    expect(PartySchema.path('addressId')).toBeUndefined();
    expect(PartySchema.path('contactId')).toBeUndefined();
    expect(PartySchema.path('bankAccountsId')).toBeUndefined();
    expect(PartySchema.path('documentsId')).toBeUndefined();
  });

  it('uses string schema types for enum-backed fields', () => {
    expect(AddressSchema.path('addressType')?.instance).toBe('String');
    expect(BankAccountSchema.path('accountType')?.instance).toBe('String');
    expect(DocSchema.path('documentType')?.instance).toBe('String');
  });

  it('stores the organization reference on Party instead of Organization', () => {
    expect(OrganizationSchema.path('partyId')).toBeUndefined();
    expect(PartySchema.path('organizationId')?.options.ref).toBe(
      'Organization',
    );
    expect(PartySchema.path('organizationId')?.isRequired).toBeFalsy();
  });

  it('defines role references for user and parent-role associations', () => {
    expect(UserSchema.path('roleId')?.instance).toBe('Array');
    expect(UserSchema.path('roleId')?.options.ref).toBe('Role');
    expect(RoleSchema.path('userId')?.options.ref).toBe('User');
    expect(RoleSchema.path('userId')?.isRequired).toBeFalsy();
    expect(RoleSchema.path('parentUserId')).toBeUndefined();
    expect(RoleSchema.path('organizationId')).toBeUndefined();
    expect(RoleSchema.path('parentRoleId')).toBeUndefined();
  });

  it('declares collection names explicitly without changing model refs', () => {
    expect(UserSchema.options.collection).toBe('users');
    expect(OrganizationSchema.options.collection).toBe('organizations');
    expect(PartySchema.options.collection).toBe('parties');
    expect(AddressSchema.options.collection).toBe('addresses');
    expect(BankAccountSchema.options.collection).toBe('bankaccounts');
    expect(ContactSchema.options.collection).toBe('contacts');
    expect(DocSchema.options.collection).toBe('docs');
    expect(RoleSchema.options.collection).toBe('roles');
  });

  it('inherits optional createdBy and updatedBy ObjectId references to User from BaseSchema', () => {
    for (const path of [
      UserSchema.path('createdBy'),
      UserSchema.path('updatedBy'),
      OrganizationSchema.path('createdBy'),
      OrganizationSchema.path('updatedBy'),
      PartySchema.path('createdBy'),
      PartySchema.path('updatedBy'),
      AddressSchema.path('createdBy'),
      AddressSchema.path('updatedBy'),
      BankAccountSchema.path('createdBy'),
      BankAccountSchema.path('updatedBy'),
      ContactSchema.path('createdBy'),
      ContactSchema.path('updatedBy'),
      DocSchema.path('createdBy'),
      DocSchema.path('updatedBy'),
      RoleSchema.path('createdBy'),
      RoleSchema.path('updatedBy'),
    ]) {
      expect(path?.instance).toBe('ObjectId');
      expect(path?.options.ref).toBe('User');
      expect(path?.isRequired).toBeFalsy();
    }
  });

  it('defines slug fields and compound unique indexes', () => {
    expect(OrganizationSchema.path('slug')?.isRequired).toBe(true);
    expect(PartySchema.path('slug')?.isRequired).toBe(true);
    expect(RoleSchema.path('slug')?.isRequired).toBe(true);

    const partyIndexes = PartySchema.indexes();
    expect(partyIndexes).toEqual(
      expect.arrayContaining([
        [{ slug: 1, userId: 1 }, expect.objectContaining({ unique: true })],
      ]),
    );

    const contactIndexes = ContactSchema.indexes();
    expect(contactIndexes).toEqual(
      expect.arrayContaining([
        [{ contactType: 1, value: 1 }, expect.objectContaining({ unique: true })],
      ]),
    );

    const addressIndexes = AddressSchema.indexes();
    expect(addressIndexes).toEqual(
      expect.arrayContaining([
        [
          { partyId: 1, latitude: 1, longitude: 1 },
          expect.objectContaining({
            unique: true,
            partialFilterExpression: {
              latitude: { $type: 'number' },
              longitude: { $type: 'number' },
            },
          }),
        ],
      ]),
    );

    const docIndexes = DocSchema.indexes();
    expect(docIndexes).toEqual(
      expect.arrayContaining([
        [
          { documentType: 1, documentNumber: 1 },
          expect.objectContaining({ unique: true }),
        ],
      ]),
    );

    const roleIndexes = RoleSchema.indexes();
    expect(roleIndexes).toEqual(
      expect.arrayContaining([
        [
          { slug: 1, createdBy: 1 },
          expect.objectContaining({ unique: true }),
        ],
      ]),
    );

    const bankIndexes = BankAccountSchema.indexes();
    expect(bankIndexes).toEqual(
      expect.arrayContaining([[{ accountNumberLast4: 1 }, expect.any(Object)]]),
    );
  });
});
