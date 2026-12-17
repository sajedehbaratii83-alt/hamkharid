import type { SmsMessage, SmsProvider } from "../ports";

/**
 * DEVELOPMENT ONLY. Prints the message (including the OTP) to the server console
 * instead of sending an SMS. It can only be created when ENABLE_MOCK_SMS=true,
 * and the app refuses to start with that flag in production (see env.schema.ts).
 */
export class MockSmsProvider implements SmsProvider {
  async send(message: SmsMessage): Promise<{ ok: boolean }> {
    console.info(`\n[MOCK SMS - dev only] to=${message.to}\n${message.text}\n`);
    return { ok: true };
  }
}
