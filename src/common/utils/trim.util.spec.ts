import {
  escapeRegex,
  formatCodeAsName,
  normalizeContactValue,
  slugifyCode,
  toBoolean,
  toLowercaseArray,
  trimCollapseSpaces,
  trimLowercase,
  trimOptional,
  trimUppercase,
  trimValue,
} from './trim.util';

describe('trim.util', () => {
  it('trims nested strings while preserving passwords and tokens', () => {
    const input = {
      email: '  user@example.com  ',
      password: '  keep spaces  ',
      refreshToken: '  token-value  ',
      code: '  acme_corp  ',
      party: {
        displayName: '  Acme  ',
        tags: ['  one  ', '  two  '],
      },
    };

    expect(trimValue(input)).toEqual({
      email: 'user@example.com',
      password: '  keep spaces  ',
      refreshToken: '  token-value  ',
      code: 'acme_corp',
      party: {
        displayName: 'Acme',
        tags: ['one', 'two'],
      },
    });
  });

  it('provides focused class-transformer helpers', () => {
    expect(trimLowercase({ value: '  USER@Example.COM  ' })).toBe(
      'user@example.com',
    );
    expect(trimUppercase({ value: '  hdfc0001234  ' })).toBe('HDFC0001234');
    expect(trimCollapseSpaces({ value: '  Acme   Corp  Ltd  ' })).toBe(
      'Acme Corp Ltd',
    );
    expect(trimOptional({ value: '   ' })).toBeUndefined();
    expect(trimOptional({ value: '  search  ' })).toBe('search');
    expect(toBoolean({ value: ' TRUE ' })).toBe(true);
    expect(toBoolean({ value: ' false ' })).toBe(false);
    expect(toBoolean({ value: 'invalid' })).toBe('invalid');
    expect(toLowercaseArray({ value: [' READ ', 'Write'] })).toEqual([
      'read',
      'write',
    ]);
    expect(
      normalizeContactValue({
        value: '  Support@Acme.COM ',
        obj: { contactType: 'email' },
      }),
    ).toBe('support@acme.com');
    expect(
      normalizeContactValue({
        value: '  +919876543210  ',
        obj: { contactType: 'phone' },
      }),
    ).toBe('+919876543210');
  });

  it('slugifies codes, formats titles, and escapes regex characters', () => {
    expect(slugifyCode('  Acme Corp Pvt. Ltd.  ')).toBe('ACME_CORP_PVT_LTD');
    expect(formatCodeAsName('sub-vendor')).toBe('Sub Vendor');
    expect(escapeRegex('a.b*(c)+?')).toBe('a\\.b\\*\\(c\\)\\+\\?');
  });
});
