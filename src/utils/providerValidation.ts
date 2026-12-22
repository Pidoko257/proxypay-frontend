export const SUPPORTED_PROVIDERS = [
  'mtn_momo',
  'airtel_money',
  'orange_money',
  'mpesa',
  'paystack',
  'flutterwave',
] as const;

export type SupportedProvider = (typeof SUPPORTED_PROVIDERS)[number];

const PROVIDER_SET = new Set<string>(SUPPORTED_PROVIDERS);

export function validateProviderName(raw: string): {
  valid: boolean;
  provider: SupportedProvider | null;
  error: string | null;
} {
  const normalized = raw.trim().toLowerCase();
  if (!PROVIDER_SET.has(normalized)) {
    return {
      valid: false,
      provider: null,
      error: `Unsupported provider: ${raw}`,
    };
  }
  return { valid: true, provider: normalized as SupportedProvider, error: null };
}
