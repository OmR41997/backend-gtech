import { UserSchema } from './user.schema';

describe('UserSchema', () => {
  it('inherits the human-readable id and defines its own timestamps', () => {
    const idPath = UserSchema.path('id');

    expect(idPath?.instance).toBe('String');
    expect(idPath?.isRequired).toBe(true);
    expect(UserSchema.options.timestamps).toBe(true);
    expect(UserSchema.path('createdAt')).toBeDefined();
    expect(UserSchema.path('updatedAt')).toBeDefined();
  });

  it('stores role references as an array of ObjectIds', () => {
    expect(UserSchema.path('roleId')?.instance).toBe('Array');
  });

  it('does not store organizationId directly on User', () => {
    expect(UserSchema.path('organizationId')).toBeUndefined();
  });
});
