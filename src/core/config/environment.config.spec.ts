import { validateEnvironment } from './environment.config';

describe('validateEnvironment', () => {
  it('defaults the port to 3000', () => {
    expect(validateEnvironment({}).port).toBe(3000);
  });

  it('sets default local cache capacity limits', () => {
    expect(validateEnvironment({}).cache.local).toEqual({
      maxEntries: 10_000,
      maxBytes: 32 * 1024 * 1024,
    });
  });

  it('accepts local cache capacity overrides', () => {
    expect(
      validateEnvironment({
        CACHE_LOCAL_MAX_ENTRIES: '250',
        CACHE_LOCAL_MAX_BYTES: '1048576',
      }).cache.local,
    ).toEqual({ maxEntries: 250, maxBytes: 1_048_576 });
  });

  it('clamps CACHE_LOCAL_MAX_BYTES to 512 MB instead of throwing', () => {
    const maxBytes = 512 * 1024 * 1024;
    expect(
      validateEnvironment({
        CACHE_LOCAL_MAX_BYTES: String(maxBytes),
      }).cache.local.maxBytes,
    ).toBe(maxBytes);

    expect(
      validateEnvironment({
        CACHE_LOCAL_MAX_BYTES: String(maxBytes + 1),
      }).cache.local.maxBytes,
    ).toBe(maxBytes);
  });

  it('sets default cache TTL limits', () => {
    expect(validateEnvironment({}).cache.ttl).toEqual({
      defaultSeconds: 7 * 24 * 60 * 60,
      maxSeconds: 30 * 24 * 60 * 60,
    });
  });

  it('accepts cache TTL overrides', () => {
    expect(
      validateEnvironment({
        CACHE_DEFAULT_TTL_SECONDS: '3600',
        CACHE_MAX_TTL_SECONDS: '86400',
      }).cache.ttl,
    ).toEqual({ defaultSeconds: 3600, maxSeconds: 86400 });
  });

  it.each(['0', '-1', '1.5', 'not-a-number', '9007199254740992'])(
    'rejects invalid CACHE_DEFAULT_TTL_SECONDS value %s',
    (value) => {
      expect(() =>
        validateEnvironment({ CACHE_DEFAULT_TTL_SECONDS: value }),
      ).toThrow('CACHE_DEFAULT_TTL_SECONDS must be a positive integer');
    },
  );

  it('rejects CACHE_MAX_TTL_SECONDS smaller than CACHE_DEFAULT_TTL_SECONDS', () => {
    expect(() =>
      validateEnvironment({
        CACHE_DEFAULT_TTL_SECONDS: '7200',
        CACHE_MAX_TTL_SECONDS: '3600',
      }),
    ).toThrow(
      'CACHE_MAX_TTL_SECONDS must be greater than or equal to CACHE_DEFAULT_TTL_SECONDS',
    );
  });

  it('parses PORT as a number', () => {
    expect(validateEnvironment({ PORT: '8080' }).port).toBe(8080);
  });

  it('provides default, auth, and otpResend throttle settings', () => {
    expect(validateEnvironment({}).throttle).toEqual({
      limit: 100,
      windowMs: 60_000,
      auth: {
        limit: 10,
        windowMs: 60_000,
      },
      otpResend: {
        limit: 1,
        windowMs: 60_000,
      },
    });
  });

  it('parses throttle environment overrides', () => {
    expect(
      validateEnvironment({
        THROTTLE_LIMIT: '250',
        THROTTLE_WINDOW_MS: '30000',
        AUTH_THROTTLE_LIMIT: '12',
        AUTH_THROTTLE_WINDOW_MS: '15000',
        OTP_RESEND_THROTTLE_LIMIT: '2',
        OTP_RESEND_THROTTLE_WINDOW_MS: '120000',
      }).throttle,
    ).toEqual({
      limit: 250,
      windowMs: 30_000,
      auth: {
        limit: 12,
        windowMs: 15_000,
      },
      otpResend: {
        limit: 2,
        windowMs: 120_000,
      },
    });
  });

  it('provides default passwordReset settings and derives otpResend cooldown window', () => {
    const env = validateEnvironment({ RESET_RESEND_COOLDOWN_SECONDS: '90' });
    expect(env.passwordReset).toEqual({
      otpLength: 6,
      otpTtlSeconds: 600,
      tokenByteLength: 32,
      tokenTtlSeconds: 900,
      resendCooldownSeconds: 90,
      maxAttempts: 5,
    });
    expect(env.throttle.otpResend.windowMs).toBe(90_000);
  });

  it.each(['3', '11'])(
    'rejects out-of-range RESET_OTP_LENGTH value %s',
    (value) => {
      expect(() =>
        validateEnvironment({ RESET_OTP_LENGTH: value }),
      ).toThrow('RESET_OTP_LENGTH must be an integer between 4 and 10');
    },
  );

  it.each(['15', '129'])(
    'rejects out-of-range RESET_TOKEN_BYTE_LENGTH value %s',
    (value) => {
      expect(() =>
        validateEnvironment({ RESET_TOKEN_BYTE_LENGTH: value }),
      ).toThrow('RESET_TOKEN_BYTE_LENGTH must be an integer between 16 and 128');
    },
  );

  it.each(['0', '-1', '1.5', 'not-a-number', '9007199254740992'])(
    'rejects invalid THROTTLE_LIMIT value %s',
    (value) => {
      expect(() => validateEnvironment({ THROTTLE_LIMIT: value })).toThrow(
        'THROTTLE_LIMIT must be a positive integer',
      );
    },
  );

  it('rejects unsupported application protocols', () => {
    expect(() => validateEnvironment({ APP_PROTOCOL: 'ftp' })).toThrow(
      'APP_PROTOCOL must be http or https',
    );
  });

  it('rejects invalid port values', () => {
    expect(() => validateEnvironment({ PORT: 'not-a-port' })).toThrow(
      'PORT must be an integer between 0 and 65535',
    );
  });

  const createProductionConfig = (
    overrides: Record<string, string> = {},
  ): Record<string, string> => ({
    NODE_ENV: 'production',
    JWT_ACCESS_SECRET: 'secure-access-secret',
    JWT_REFRESH_SECRET: 'secure-refresh-secret',
    DEFAULT_ADMIN_EMAIL: 'admin@example.com',
    DEFAULT_ADMIN_PASSWORD: 'a-strong-password',
    ...overrides,
  });

  it.each([
    'JWT_ACCESS_SECRET',
    'JWT_REFRESH_SECRET',
    'DEFAULT_ADMIN_EMAIL',
    'DEFAULT_ADMIN_PASSWORD',
  ])('requires %s in production', (missingKey) => {
    const config = createProductionConfig();
    delete config[missingKey];

    expect(() => validateEnvironment(config)).toThrow(
      `Missing required environment variable "${missingKey}" for production. Please set ${missingKey}.`,
    );
  });

  it('reports blank production credentials as missing', () => {
    expect(() =>
      validateEnvironment(
        createProductionConfig({
          JWT_ACCESS_SECRET: '   ',
        }),
      ),
    ).toThrow(
      'Missing required environment variable "JWT_ACCESS_SECRET" for production. Please set JWT_ACCESS_SECRET.',
    );
  });

  it('rejects the development defaults in production', () => {
    expect(() =>
      validateEnvironment(
        createProductionConfig({
          JWT_ACCESS_SECRET: 'super_secret',
        }),
      ),
    ).toThrow(
      'JWT_ACCESS_SECRET must not use the development default in production. Set a secure value for JWT_ACCESS_SECRET.',
    );
  });

  it('rejects identical access and refresh secrets in production', () => {
    expect(() =>
      validateEnvironment(
        createProductionConfig({
          JWT_ACCESS_SECRET: 'same-secret',
          JWT_REFRESH_SECRET: 'same-secret',
        }),
      ),
    ).toThrow(
      'JWT_REFRESH_SECRET must be different from JWT_ACCESS_SECRET in production.',
    );
  });

  it('keeps empty admin credentials outside production', () => {
    expect(validateEnvironment({}).admin).toEqual({
      email: '',
      password: '',
    });
  });

  it('defaults bcrypt salt rounds to 10', () => {
    expect(validateEnvironment({}).bcrypt).toEqual({ saltRounds: 10 });
  });

  it('parses BCRYPT_SALT_ROUNDS override', () => {
    expect(
      validateEnvironment({ BCRYPT_SALT_ROUNDS: '12' }).bcrypt,
    ).toEqual({ saltRounds: 12 });
  });

  it.each(['0', '-1', '1.5', 'not-a-number', '9007199254740992'])(
    'rejects invalid BCRYPT_SALT_ROUNDS value %s',
    (value) => {
      expect(() =>
        validateEnvironment({ BCRYPT_SALT_ROUNDS: value }),
      ).toThrow('BCRYPT_SALT_ROUNDS must be a positive integer');
    },
  );

  it.each(['3', '32'])(
    'rejects out-of-range BCRYPT_SALT_ROUNDS value %s',
    (value) => {
      expect(() =>
        validateEnvironment({ BCRYPT_SALT_ROUNDS: value }),
      ).toThrow('BCRYPT_SALT_ROUNDS must be an integer between 4 and 31');
    },
  );

  it.each([undefined, '', '   ', ',', '*'])(
    'defaults corsOrigins to * when CORS_ORIGINS is %p',
    (value) => {
      const env = value === undefined ? {} : { CORS_ORIGINS: value };
      expect(validateEnvironment(env).corsOrigins).toBe('*');
    },
  );

  it('normalizes comma-separated CORS_ORIGINS', () => {
    expect(
      validateEnvironment({
        CORS_ORIGINS: ' http://localhost:3000 , , http://localhost:3001 ',
      }).corsOrigins,
    ).toBe('http://localhost:3000,http://localhost:3001');
  });

  it('opens corsOrigins to * when wildcard is included in CORS_ORIGINS', () => {
    expect(
      validateEnvironment({
        CORS_ORIGINS: 'http://localhost:3000, *',
      }).corsOrigins,
    ).toBe('*');
  });
});
