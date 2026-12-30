/**
 * Pluggable OTP delivery for Forgot Password (Email + SMS).
 *
 * Email providers (in priority order):
 *   1. Resend HTTP API (`RESEND_API_KEY` + `OTP_EMAIL_FROM`)
 *   2. Custom webhook (`OTP_EMAIL_WEBHOOK_URL`, optional `OTP_WEBHOOK_SECRET`)
 *
 * SMS providers (in priority order):
 *   1. Twilio REST API (`TWILIO_ACCOUNT_SID` + `TWILIO_AUTH_TOKEN` + `TWILIO_FROM_NUMBER`)
 *   2. Custom webhook (`OTP_SMS_WEBHOOK_URL`, optional `OTP_WEBHOOK_SECRET`)
 *
 * Fallback:
 *   - In development / test (when no live provider is configured for the requested channel),
 *     logs the OTP cleanly to the server console and returns `devCode` for local preview.
 *   - In production, refuses with a clear configuration error instead of exposing codes.
 */
import type { OtpChannel } from '@/contracts/api/auth';
import { ServiceError } from '@/server/services/shared/errors';

export interface OtpMessage {
  channel: OtpChannel;
  destination: string;
  code: string;
  userName: string;
  expiresMinutes: number;
}

export interface OtpDeliveryResult {
  mode: 'live' | 'dev';
  /** Populated strictly in non-production when using the local dev fallback. */
  devCode?: string;
}

export interface OtpDeliveryProvider {
  send(message: OtpMessage): Promise<OtpDeliveryResult>;
}

export interface OtpDeliveryConfig {
  nodeEnv: 'development' | 'production' | 'test';
  resendApiKey?: string;
  emailFrom?: string;
  emailWebhookUrl?: string;
  twilioAccountSid?: string;
  twilioAuthToken?: string;
  twilioFromNumber?: string;
  smsWebhookUrl?: string;
  webhookSecret?: string;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

async function sendResendEmail(
  cfg: { apiKey: string; from: string },
  msg: OtpMessage,
): Promise<void> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: cfg.from,
      to: [msg.destination],
      subject: `Your NxtWave Robotics Lab Portal code: ${msg.code}`,
      text: `Hi ${msg.userName},\n\nUse this one-time code to sign in to the Robotics Lab Portal: ${msg.code}\n\nIt expires in ${msg.expiresMinutes} minutes. If you didn't request this, you can safely ignore this message.`,
      html: `<p>Hi ${escapeHtml(msg.userName)},</p><p>Use this one-time code to sign in to the Robotics Lab Portal:</p><p style="font-size:28px;font-weight:700;letter-spacing:6px;margin:16px 0;">${msg.code}</p><p>This code expires in ${msg.expiresMinutes} minutes. If you didn't request this, you can safely ignore this email.</p>`,
    }),
  });
  if (!res.ok) {
    throw new ServiceError('INTERNAL', 'Could not send the email code right now.', {
      action: 'Wait a moment and try again, or try your phone number.',
    });
  }
}

async function sendTwilioSms(
  cfg: { accountSid: string; authToken: string; fromNumber: string },
  msg: OtpMessage,
): Promise<void> {
  const body = new URLSearchParams({
    To: msg.destination,
    From: cfg.fromNumber,
    Body: `NxtWave Robotics Lab Portal: your one-time sign-in code is ${msg.code}. Expires in ${msg.expiresMinutes} minutes.`,
  });
  const auth = Buffer.from(`${cfg.accountSid}:${cfg.authToken}`).toString('base64');
  const res = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(cfg.accountSid)}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    },
  );
  if (!res.ok) {
    throw new ServiceError('INTERNAL', 'Could not send the SMS code right now.', {
      action: 'Wait a moment and try again, or try your email address.',
    });
  }
}

async function sendWebhook(
  url: string,
  secret: string | undefined,
  msg: OtpMessage,
): Promise<void> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (secret) headers['X-OTP-Webhook-Secret'] = secret;
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      channel: msg.channel,
      destination: msg.destination,
      code: msg.code,
      userName: msg.userName,
      expiresMinutes: msg.expiresMinutes,
    }),
  });
  if (!res.ok) {
    throw new ServiceError('INTERNAL', 'Could not deliver the one-time code right now.', {
      action: 'Wait a moment and try again.',
    });
  }
}

export function createOtpDeliveryProvider(config: OtpDeliveryConfig): OtpDeliveryProvider {
  return {
    async send(message) {
      if (message.channel === 'EMAIL') {
        if (config.resendApiKey && config.emailFrom) {
          await sendResendEmail({ apiKey: config.resendApiKey, from: config.emailFrom }, message);
          return { mode: 'live' };
        }
        if (config.emailWebhookUrl) {
          await sendWebhook(config.emailWebhookUrl, config.webhookSecret, message);
          return { mode: 'live' };
        }
      } else {
        if (config.twilioAccountSid && config.twilioAuthToken && config.twilioFromNumber) {
          await sendTwilioSms(
            {
              accountSid: config.twilioAccountSid,
              authToken: config.twilioAuthToken,
              fromNumber: config.twilioFromNumber,
            },
            message,
          );
          return { mode: 'live' };
        }
        if (config.smsWebhookUrl) {
          await sendWebhook(config.smsWebhookUrl, config.webhookSecret, message);
          return { mode: 'live' };
        }
      }

      if (config.nodeEnv === 'production') {
        throw new ServiceError(
          'INTERNAL',
          `${message.channel === 'EMAIL' ? 'Email' : 'SMS'} recovery codes are not configured yet.`,
          {
            action:
              'Try the other recovery method if available, or ask the Central Manager for help.',
          },
        );
      }

      // Safe local development / test fallback (never active in production).
      console.info(
        `[DEV OTP] channel=${message.channel} to=${message.destination} code=${message.code} (expires in ${message.expiresMinutes}m)`,
      );
      return { mode: 'dev', devCode: message.code };
    },
  };
}
