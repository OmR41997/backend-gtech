import { TrimPipe } from './trim.pipe';

describe('TrimPipe', () => {
  const pipe = new TrimPipe();

  it('trims body, query, and param strings while skipping sensitive keys', () => {
    const transformed = pipe.transform(
      {
        email: '  test@example.com ',
        password: '  Pass@123  ',
        role: { roleCode: '  vendor  ', name: '  Vendor  ' },
      },
      { type: 'body' },
    );

    expect(transformed).toEqual({
      email: 'test@example.com',
      password: '  Pass@123  ',
      role: { roleCode: 'vendor', name: 'Vendor' },
    });
  });

  it('skips top-level sensitive param names and non-http metadata types', () => {
    expect(
      pipe.transform('  secret-pass  ', { type: 'body', data: 'password' }),
    ).toBe('  secret-pass  ');
    expect(
      pipe.transform('  untouched  ', { type: 'custom' }),
    ).toBe('  untouched  ');
  });
});
