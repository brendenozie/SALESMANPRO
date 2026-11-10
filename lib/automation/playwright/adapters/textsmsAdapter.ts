/**
 * lib/automation/playwright/adapters/textsmsAdapter.ts
 *
 * Super Admin Functional Healthcheck & Credential Staging Adapter for TextSMS Kenya Gateway.
 */

import { ProviderAdapter, OnboardingStep } from './types';
import { ProviderOnboardingMetadata, ProviderValidationResult } from '../types';
import { safeLog, formatSafeError } from '../secretRedaction';

export class TextSmsAdapter implements ProviderAdapter {
  public metadata: ProviderOnboardingMetadata = {
    providerId: 'comm-textsms',
    serviceName: 'TextSMS Kenya (Platform SMS Gateway)',
    category: 'COMMUNICATIONS',
    portalUrl: 'https://sms.textsms.co.ke/',
    docUrl: 'https://sms.textsms.co.ke/api/docs',
    accountType: 'Licensed Bulk SMS & Transactional Gateway',
    requiredScopes: ['SMS Broadcast', 'SMS Status Callback'],
    webhookUrls: ['/api/webhooks/sms'],
    prerequisites: [
      {
        title: 'Active TextSMS Account',
        description: 'Approved business account with partner ID and API key on sms.textsms.co.ke.',
        docUrl: 'https://sms.textsms.co.ke/',
      },
      {
        title: 'Registered Sender ID / Shortcode',
        description: 'Communications Authority of Kenya (CAK) approved alphanumeric Sender ID.',
      },
    ],
    fields: [
      {
        key: 'apiKey',
        label: 'API Key',
        description: 'TextSMS alphanumeric API key',
        envVar: 'SMS_API_KEY',
        isSecret: true,
        required: true,
        placeholder: '••••••••••••••••',
      },
      {
        key: 'partnerId',
        label: 'Partner ID',
        description: 'Numeric partner identification assigned by TextSMS',
        envVar: 'SMS_PARTNER_ID',
        isSecret: false,
        required: true,
        placeholder: '10234',
      },
      {
        key: 'senderId',
        label: 'Default Sender ID / Shortcode',
        description: 'Platform master alphanumeric sender name (e.g. TEXTSMS)',
        envVar: 'SMS_SENDER_ID',
        isSecret: false,
        required: true,
        placeholder: 'TEXTSMS',
      },
      {
        key: 'baseUrl',
        label: 'Gateway Base URL',
        description: 'REST endpoint base URL',
        envVar: 'SMS_BASE_URL',
        isSecret: false,
        required: false,
        placeholder: 'https://sms.textsms.co.ke/api/services',
      },
    ],
  };

  public getOnboardingSteps(): OnboardingStep[] {
    return [
      {
        stepNumber: 1,
        title: 'Login to TextSMS Portal',
        description: 'Access the TextSMS management console at https://sms.textsms.co.ke/.',
        actionRequired: 'USER_SUPERVISED',
        portalSubpath: '/',
      },
      {
        stepNumber: 2,
        title: 'Obtain API Key & Partner ID',
        description: 'Navigate to Developer Settings / API Access to generate or copy credentials.',
        actionRequired: 'USER_SUPERVISED',
        fieldsToExtract: ['SMS_API_KEY', 'SMS_PARTNER_ID', 'SMS_SENDER_ID'],
      },
      {
        stepNumber: 3,
        title: 'Configure Delivery Callback Webhook',
        description: 'Set status callback URL to https://salesmanpro.store/api/webhooks/sms for real-time delivery receipts.',
        actionRequired: 'USER_SUPERVISED',
      },
    ];
  }

  public async verifyCredentials(credentials: Record<string, string>): Promise<ProviderValidationResult> {
    const apiKey = credentials.SMS_API_KEY || process.env.SMS_API_KEY;
    const partnerId = credentials.SMS_PARTNER_ID || process.env.SMS_PARTNER_ID;
    const baseUrl = credentials.SMS_BASE_URL || process.env.SMS_BASE_URL || 'https://sms.textsms.co.ke/api/services';

    if (!apiKey || !partnerId) {
      return {
        providerId: this.metadata.providerId,
        success: false,
        testedAt: new Date().toISOString(),
        environment: (process.env.NODE_ENV as any) || 'development',
        credentialStatus: 'INVALID',
        message: 'SMS_API_KEY or SMS_PARTNER_ID is missing from environment/credentials.',
      };
    }

    try {
      safeLog('Testing TextSMS Kenya gateway connectivity and account balance...');
      const endpoint = `${baseUrl.replace(/\/$/, '')}/getbalance/?apikey=${encodeURIComponent(apiKey)}&partnerID=${encodeURIComponent(partnerId)}`;

      const response = await fetch(endpoint, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });

      const data = await response.json().catch(() => ({}));

      if (response.ok && data?.response?.credit !== undefined) {
        return {
          providerId: this.metadata.providerId,
          success: true,
          testedAt: new Date().toISOString(),
          environment: (process.env.NODE_ENV as any) || 'development',
          credentialStatus: 'VALID',
          message: `TextSMS connectivity verified. Current account balance: ${data.response.credit} credits.`,
          accountDetails: {
            accountId: partnerId,
            accountName: `TextSMS [Partner: ${partnerId}]`,
            permissions: ['SMS Broadcast', 'Balance Query'],
          },
        };
      }

      // If gateway returns custom response code or error
      if (data?.response?.["response-description"]) {
        return {
          providerId: this.metadata.providerId,
          success: false,
          testedAt: new Date().toISOString(),
          environment: (process.env.NODE_ENV as any) || 'development',
          credentialStatus: 'INVALID',
          message: `TextSMS gateway responded: ${data.response["response-description"]}`,
        };
      }

      return {
        providerId: this.metadata.providerId,
        success: response.ok,
        testedAt: new Date().toISOString(),
        environment: (process.env.NODE_ENV as any) || 'development',
        credentialStatus: response.ok ? 'VALID' : 'INVALID',
        message: response.ok ? 'Gateway reachable.' : `Gateway responded with HTTP ${response.status}`,
      };
    } catch (err: any) {
      return {
        providerId: this.metadata.providerId,
        success: false,
        testedAt: new Date().toISOString(),
        environment: (process.env.NODE_ENV as any) || 'development',
        credentialStatus: 'INVALID',
        message: formatSafeError(err),
        error: err.message,
      };
    }
  }
}

export const textsmsAdapter = new TextSmsAdapter();
