import {
  LOCAL_CACHE_MAX_BYTES_DEFAULT,
  LOCAL_CACHE_MAX_BYTES_LIMIT,
} from '@common/constants/cache.constant';

export const validateEnvironment = (config: Record<string, unknown>) => {
  const getString = (key: string, defaultValue: string) => {
    const value = config[key];
    return typeof value === 'string' ? value : defaultValue;
  };
  const getPositiveInteger = (key: string, defaultValue: number) => {
    const value = config[key];
    if (value === undefined) {
      return defaultValue;
    }
    if (typeof value !== 'string' || !/^\d+$/.test(value)) {
      throw new Error(`${key} must be a positive integer`);
    }
    const parsedValue = Number(value);
    if (!Number.isSafeInteger(parsedValue) || parsedValue < 1) {
      throw new Error(`${key} must be a positive integer`);
    }
    return parsedValue;
  };

  const configuredProtocol = getString('APP_PROTOCOL', 'http');
  if (configuredProtocol !== 'http' && configuredProtocol !== 'https') {
    throw new Error('APP_PROTOCOL must be http or https');
  }
  const protocol: 'http' | 'https' = configuredProtocol;
  const nodeEnv = getString('NODE_ENV', 'development');
  const portValue = getString('PORT', '3000');
  if (!/^\d+$/.test(portValue)) {
    throw new Error('PORT must be an integer between 0 and 65535');
  }
  const port = Number(portValue);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error('PORT must be an integer between 0 and 65535');
  }
  const getCredential = (key: string, developmentDefault: string) => {
    const value = config[key];
    if (
      nodeEnv === 'production' &&
      (typeof value !== 'string' || value.trim() === '')
    ) {
      throw new Error(
        `Missing required environment variable "${key}" for production. Please set ${key}.`,
      );
    }
    const credential = typeof value === 'string' ? value : developmentDefault;
    if (
      nodeEnv === 'production' &&
      developmentDefault !== '' &&
      credential.trim() === developmentDefault
    ) {
      throw new Error(
        `${key} must not use the development default in production. Set a secure value for ${key}.`,
      );
    }
    return credential;
  };
  const mongodbUri = getString(
    'MONGODB_URI',
    'mongodb://127.0.0.1:27017/ips_db',
  );

  const accessSecret = getCredential(
    'JWT_ACCESS_SECRET',
    'super_secret',
  );
  const accessExpiresIn = getString('JWT_ACCESS_EXPIRES_IN', '7d');
  const refreshSecret = getCredential(
    'JWT_REFRESH_SECRET',
    'super_secret',
  );
  if (
    nodeEnv === 'production' &&
    refreshSecret.trim() === accessSecret.trim()
  ) {
    throw new Error(
      'JWT_REFRESH_SECRET must be different from JWT_ACCESS_SECRET in production.',
    );
  }
  const refreshExpiresIn = getString('JWT_REFRESH_EXPIRES_IN', '7d');
  const parsedCorsOrigins = getString('CORS_ORIGINS', '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
  const corsOrigins =
    parsedCorsOrigins.length === 0 || parsedCorsOrigins.includes('*')
      ? '*'
      : parsedCorsOrigins.join(',');
  const enableSwagger = config.ENABLE_SWAGGER;
  const adminEmail = getCredential('DEFAULT_ADMIN_EMAIL', '');
  const adminPassword = getCredential('DEFAULT_ADMIN_PASSWORD', '');
  const bcryptSaltRounds = getPositiveInteger('BCRYPT_SALT_ROUNDS', 10);
  if (bcryptSaltRounds < 4 || bcryptSaltRounds > 31) {
    throw new Error('BCRYPT_SALT_ROUNDS must be an integer between 4 and 31');
  }

  const resetOtpLength = getPositiveInteger('RESET_OTP_LENGTH', 6);
  if (resetOtpLength < 4 || resetOtpLength > 10) {
    throw new Error('RESET_OTP_LENGTH must be an integer between 4 and 10');
  }
  const resetOtpTtlSeconds = getPositiveInteger('RESET_OTP_TTL_SECONDS', 10 * 60);
  const resetTokenByteLength = getPositiveInteger('RESET_TOKEN_BYTE_LENGTH', 32);
  if (resetTokenByteLength < 16 || resetTokenByteLength > 128) {
    throw new Error('RESET_TOKEN_BYTE_LENGTH must be an integer between 16 and 128');
  }
  const resetTokenTtlSeconds = getPositiveInteger('RESET_TOKEN_TTL_SECONDS', 15 * 60);
  const resetResendCooldownSeconds = getPositiveInteger(
    'RESET_RESEND_COOLDOWN_SECONDS',
    60,
  );
  const resetMaxAttempts = getPositiveInteger('RESET_MAX_ATTEMPTS', 5);

  const localCacheMaxBytes = Math.min(
    getPositiveInteger('CACHE_LOCAL_MAX_BYTES', LOCAL_CACHE_MAX_BYTES_DEFAULT),
    LOCAL_CACHE_MAX_BYTES_LIMIT,
  );

  const defaultCacheTtlSeconds = getPositiveInteger(
    'CACHE_DEFAULT_TTL_SECONDS',
    7 * 24 * 60 * 60,
  );
  const maxCacheTtlSeconds = getPositiveInteger(
    'CACHE_MAX_TTL_SECONDS',
    30 * 24 * 60 * 60,
  );
  if (maxCacheTtlSeconds < defaultCacheTtlSeconds) {
    throw new Error(
      'CACHE_MAX_TTL_SECONDS must be greater than or equal to CACHE_DEFAULT_TTL_SECONDS',
    );
  }

  return {
    nodeEnv,
    port,
    domain: getString('DOMAIN', ''),
    protocol,
    apiPrefix: getString('API_PREFIX', 'api/v1'),
    mongodbUri,
    cache: {
      local: {
        maxEntries: getPositiveInteger('CACHE_LOCAL_MAX_ENTRIES', 10_000),
        maxBytes: localCacheMaxBytes,
      },
      ttl: {
        defaultSeconds: defaultCacheTtlSeconds,
        maxSeconds: maxCacheTtlSeconds,
      },
    },
    jwt: {
      accessSecret,
      accessExpiresIn,
      refreshSecret,
      refreshExpiresIn,
    },
    bcrypt: {
      saltRounds: bcryptSaltRounds,
    },
    admin: {
      email: adminEmail,
      password: adminPassword,
    },
    corsOrigins,
    throttle: {
      limit: getPositiveInteger('THROTTLE_LIMIT', 100),
      windowMs: getPositiveInteger('THROTTLE_WINDOW_MS', 60_000),
      auth: {
        limit: getPositiveInteger('AUTH_THROTTLE_LIMIT', 10),
        windowMs: getPositiveInteger('AUTH_THROTTLE_WINDOW_MS', 60_000),
      },
      otpResend: {
        limit: getPositiveInteger('OTP_RESEND_THROTTLE_LIMIT', 1),
        windowMs: getPositiveInteger(
          'OTP_RESEND_THROTTLE_WINDOW_MS',
          resetResendCooldownSeconds * 1000,
        ),
      },
    },
    passwordReset: {
      otpLength: resetOtpLength,
      otpTtlSeconds: resetOtpTtlSeconds,
      tokenByteLength: resetTokenByteLength,
      tokenTtlSeconds: resetTokenTtlSeconds,
      resendCooldownSeconds: resetResendCooldownSeconds,
      maxAttempts: resetMaxAttempts,
    },
    swagger: {
      enabled: nodeEnv !== 'production' && enableSwagger !== 'false',
    },
    JWT_SECRET: getString('JWT_SECRET', accessSecret),
    JWT_EXPIRES_IN: getString('JWT_EXPIRES_IN', '7d'),
    CORS_ORIGINS: corsOrigins,
    ENABLE_SWAGGER: typeof enableSwagger === 'string' ? enableSwagger : false,
  };
};
