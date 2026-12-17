import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

export const OTP_LENGTH = 6;

/** Cryptographically random numeric code, e.g. "042917". Never a fixed/universal code. */
export function generateOtp(): string {
  return String(randomInt(0, 10 ** OTP_LENGTH)).padStart(OTP_LENGTH, "0");
}

/**
 * HMAC of the code, bound to the challenge id and phone, so a leaked database row
 * cannot be replayed for another challenge. (A 6-digit code can still be brute-forced
 * offline from a leaked hash; the short expiry + attempt limit are the real protection.)
 */
export function hashOtp(secret: string, challengeId: string, phone: string, code: string): string {
  return createHmac("sha256", secret).update(`otp|${challengeId}|${phone}|${code}`).digest("hex");
}

/** Constant-time comparison. */
export function otpMatches(
  expectedHash: string,
  secret: string,
  challengeId: string,
  phone: string,
  code: string,
): boolean {
  const actual = Buffer.from(hashOtp(secret, challengeId, phone, code), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Keyed hash for identifiers we must not store raw (IP addresses, phone numbers in rate-limit keys). */
export function hashIdentifier(secret: string, kind: "ip" | "phone", value: string): string {
  return createHmac("sha256", secret).update(`${kind}|${value}`).digest("hex").slice(0, 32);
}
