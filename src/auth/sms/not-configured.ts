import type { SmsMessage, SmsProvider } from "../ports";

/**
 * Used when no real SMS provider has been wired in yet. Sending fails safely:
 * the OTP is never logged, and the user sees a generic "could not send" message.
 */
export class NotConfiguredSmsProvider implements SmsProvider {
  async send(_message: SmsMessage): Promise<{ ok: boolean }> {
    console.error("[sms] No SMS provider is configured. Set ENABLE_MOCK_SMS=true (dev) or add a real provider.");
    return { ok: false };
  }
}
