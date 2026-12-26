import {
  generateOtp,
  generateSecureToken,
  hashValue,
  verifyHashedValue,
} from './crypto.util';

describe('crypto.util OTP and token helpers', () => {
  it('generates numeric OTP of requested length', () => {
    const defaultOtp = generateOtp();
    expect(defaultOtp).toMatch(/^\d{6}$/);

    const otp8 = generateOtp(8);
    expect(otp8).toMatch(/^\d{8}$/);

    expect(() => generateOtp(3)).toThrow(RangeError);
    expect(() => generateOtp(11)).toThrow(RangeError);
  });

  it('generates URL-safe secure tokens', () => {
    const token1 = generateSecureToken();
    const token2 = generateSecureToken();

    expect(token1).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(token1.length).toBeGreaterThanOrEqual(40);
    expect(token1).not.toBe(token2);
    expect(() => generateSecureToken(8)).toThrow(RangeError);
  });

  it('hashes values deterministically and verifies in constant time', () => {
    const digest = hashValue('123456');
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(verifyHashedValue('123456', digest)).toBe(true);
    expect(verifyHashedValue('654321', digest)).toBe(false);
    expect(verifyHashedValue('123456', 'short')).toBe(false);
  });
});
