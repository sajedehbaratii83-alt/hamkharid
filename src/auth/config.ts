export interface AuthConfig {
  /** How long a one-time code stays valid. */
  otpTtlSec: number;
  /** Minimum time between two code requests for the same phone. */
  resendCooldownSec: number;
  /** Wrong guesses allowed per code before it is locked. */
  maxVerifyAttemptsPerChallenge: number;
  requestsPerPhonePerHour: number;
  requestsPerIpPerHour: number;
  verifyPerPhonePer15Min: number;
  verifyPerIpPer15Min: number;
  /** Session is dropped after this much inactivity (sliding). */
  sessionIdleSec: number;
  /** Session is dropped after this long no matter what. */
  sessionAbsoluteSec: number;
  /** last_seen is written at most this often (reduces DB writes). */
  sessionTouchIntervalSec: number;
}

const DAY = 24 * 60 * 60;

export const defaultAuthConfig: AuthConfig = {
  otpTtlSec: 120,
  resendCooldownSec: 60,
  maxVerifyAttemptsPerChallenge: 5,
  requestsPerPhonePerHour: 5,
  requestsPerIpPerHour: 20,
  verifyPerPhonePer15Min: 10,
  verifyPerIpPer15Min: 30,
  sessionIdleSec: 7 * DAY,
  sessionAbsoluteSec: 30 * DAY,
  sessionTouchIntervalSec: 5 * 60,
};
