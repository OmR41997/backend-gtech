import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from 'node:crypto';

import {
  CRYPTO_ALGORITHM,
  CRYPTO_IV_LENGTH,
} from '@common/constants/crypto.constant';

function resolveEncryptionKey(secret?: string): Buffer {
  const source =
    secret ||
    process.env.DATA_ENCRYPTION_KEY ||
    process.env.JWT_ACCESS_SECRET ||
    'dev-template-encryption-key';
  return createHash('sha256').update(source).digest();
}

export function encryptSensitiveValue(value: string, secret?: string): string {
  const key = resolveEncryptionKey(secret);
  const iv = randomBytes(CRYPTO_IV_LENGTH);
  const cipher = createCipheriv(CRYPTO_ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(value, 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSensitiveValue(
  encryptedValue: string,
  secret?: string,
): string {
  const parts = encryptedValue.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted value format.');
  }
  const [ivBase64, authTagBase64, cipherBase64] = parts;
  const key = resolveEncryptionKey(secret);
  const iv = Buffer.from(ivBase64, 'base64');
  const authTag = Buffer.from(authTagBase64, 'base64');
  const ciphertext = Buffer.from(cipherBase64, 'base64');

  const decipher = createDecipheriv(CRYPTO_ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function extractLast4(value: string): string {
  const trimmed = value.trim();
  return trimmed.slice(-4);
}

export function generateOtp(length = 6): string {
  if (!Number.isSafeInteger(length) || length < 4 || length > 10) {
    throw new RangeError('OTP length must be an integer between 4 and 10.');
  }

  return Array.from({ length }, () => randomInt(0, 10).toString()).join('');
}

export function generateSecureToken(byteLength = 32): string {
  if (!Number.isSafeInteger(byteLength) || byteLength < 16 || byteLength > 128) {
    throw new RangeError('Token byte length must be an integer between 16 and 128.');
  }

  return randomBytes(byteLength).toString('base64url');
}

export function hashValue(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function verifyHashedValue(value: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashValue(value), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  return (
    actual.length > 0 &&
    actual.length === expected.length &&
    timingSafeEqual(actual, expected)
  );
}
